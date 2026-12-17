import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { createFakeDb } from './helpers/fakeDb.js';
import { seedDemoData } from '../src/seedData.js';
import { currentPeriod, todayDate } from '../src/utils/periods.js';

// "Now" is fixed so every test is deterministic: 15 March 2026 in Manila.
const NOW = new Date('2026-03-15T04:00:00Z');
const TZ = 'Asia/Manila';

function setup() {
  const db = createFakeDb();
  const tokens = {
    admin: { uid: 'u1', email: 'Admin@Example.com' },
    stranger: { uid: 'u2', email: 'stranger@example.com' },
  };
  const app = createApp({
    db,
    verifyToken: async (token) => {
      if (!tokens[token]) throw new Error('bad token');
      return tokens[token];
    },
    adminEmails: ['admin@example.com'],
    timeZone: TZ,
    clock: () => NOW,
  });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;

  const call = async (method, path, body, token = 'admin') => {
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  };
  return { db, call, close: () => server.close() };
}

test('auth: public health check, everything else needs an allowed admin', async (t) => {
  const { call, close } = setup();
  t.after(close);

  assert.equal((await call('GET', '/api/health', undefined, null)).status, 200);
  assert.equal((await call('GET', '/api/rooms', undefined, null)).status, 401);
  assert.equal((await call('GET', '/api/rooms', undefined, 'nonsense')).status, 401);
  assert.equal((await call('GET', '/api/rooms', undefined, 'stranger')).status, 403);
  assert.equal((await call('GET', '/api/rooms')).status, 200); // email match ignores case
});

test('full flow: rooms, tenants, monthly payments, history, reports', async (t) => {
  const { call, close } = setup();
  t.after(close);

  // Rooms
  const room = await call('POST', '/api/rooms', { name: 'Room 1', capacity: 2, monthlyRate: 3000 });
  assert.equal(room.status, 201);
  assert.equal((await call('POST', '/api/rooms', { name: 'room 1', capacity: 1, monthlyRate: 1 })).status, 409);
  assert.equal((await call('POST', '/api/rooms', { name: '', capacity: 1, monthlyRate: 1 })).status, 400);

  // Tenants (rate defaults to the room's rate)
  const ana = await call('POST', '/api/tenants', { fullName: 'Ana', roomId: room.body.id, moveInDate: '2026-01-10' });
  const ben = await call('POST', '/api/tenants', { fullName: 'Ben', roomId: room.body.id, moveInDate: '2026-02-01' });
  assert.equal(ana.status, 201);
  assert.equal(ana.body.monthlyRate, 3000);
  const full = await call('POST', '/api/tenants', { fullName: 'Cy', roomId: room.body.id, moveInDate: '2026-03-01' });
  assert.equal(full.status, 409);
  assert.match(full.body.error, /full/);

  // Monthly view for January only has Ana, unpaid
  let jan = (await call('GET', '/api/payments/monthly?period=2026-01')).body;
  assert.deepEqual(jan.rows.map((r) => [r.fullName, r.expected, r.status]), [['Ana', 3000, 'unpaid']]);

  // Partial payments add up
  const p1 = await call('POST', '/api/payments', { tenantId: ana.body.id, period: '2026-01', amount: 1000, paidDate: '2026-01-12' });
  assert.equal(p1.status, 201);
  jan = (await call('GET', '/api/payments/monthly?period=2026-01')).body;
  assert.equal(jan.rows[0].status, 'partial');
  await call('POST', '/api/payments', { tenantId: ana.body.id, period: '2026-01', amount: 2000, method: 'e_wallet' });
  jan = (await call('GET', '/api/payments/monthly?period=2026-01')).body;
  assert.deepEqual([jan.rows[0].status, jan.totals.collected, jan.totals.outstanding], ['paid', 3000, 0]);

  // Validation: before move-in, bad amounts, unknown tenant
  const early = await call('POST', '/api/payments', { tenantId: ben.body.id, period: '2026-01', amount: 100 });
  assert.equal(early.status, 400);
  assert.match(early.body.error, /earlier month/);
  assert.equal((await call('POST', '/api/payments', { tenantId: ana.body.id, period: '2026-02', amount: 0 })).status, 400);
  assert.equal((await call('POST', '/api/payments', { tenantId: 'nope', period: '2026-02', amount: 5 })).status, 404);

  // Ben pays February in full; Ana's February stays unpaid
  await call('POST', '/api/payments', { tenantId: ben.body.id, period: '2026-02', amount: 3000, paidDate: '2026-02-03' });

  // Rate change from March, recorded in history
  const rate = await call('PUT', `/api/tenants/${ana.body.id}`, { monthlyRate: 3500, rateEffectiveFrom: '2026-03' });
  assert.equal(rate.status, 200);

  // Move Ben out
  const out = await call('POST', `/api/tenants/${ben.body.id}/move-out`, { moveOutDate: '2026-02-20', notes: 'Graduated' });
  assert.equal(out.status, 200);
  assert.equal((await call('POST', `/api/tenants/${ben.body.id}/move-out`, { moveOutDate: '2026-02-21' })).status, 409);
  assert.equal((await call('POST', '/api/payments', { tenantId: ben.body.id, period: '2026-03', amount: 5 })).status, 400);
  assert.equal((await call('PUT', `/api/tenants/${ben.body.id}`, { monthlyRate: 999 })).status, 400);
  assert.equal((await call('PUT', `/api/tenants/${ben.body.id}`, { notes: 'Left a good review' })).status, 200);

  // Tenant detail: ledger + history timeline
  const detail = (await call('GET', `/api/tenants/${ana.body.id}`)).body;
  assert.deepEqual(detail.ledger.map((r) => [r.period, r.expected, r.paid, r.status]), [
    ['2026-01', 3000, 3000, 'paid'],
    ['2026-02', 3000, 0, 'unpaid'],
    ['2026-03', 3500, 0, 'unpaid'],
  ]);
  assert.equal(detail.summary.balanceDue, 6500);
  assert.deepEqual(detail.events.map((e) => e.type).sort(), ['move_in', 'rate_change']);

  const note = await call('POST', `/api/tenants/${ana.body.id}/notes`, { text: 'Asked for a fan' });
  assert.equal(note.status, 201);
  const benDetail = (await call('GET', `/api/tenants/${ben.body.id}`)).body;
  assert.equal(benDetail.tenant.status, 'moved_out');
  assert.deepEqual(benDetail.events.map((e) => e.type), ['move_out', 'move_in']); // newest first

  // Tenant list filters
  assert.equal((await call('GET', '/api/tenants?status=active')).body.length, 1);
  assert.equal((await call('GET', '/api/tenants?status=former')).body.length, 1);
  assert.equal((await call('GET', '/api/tenants')).body.length, 2);

  // The freed bed can be used again
  assert.equal((await call('POST', '/api/tenants', { fullName: 'Cy', roomId: room.body.id, moveInDate: '2026-03-01' })).status, 201);
  assert.equal((await call('POST', `/api/tenants/${ben.body.id}/undo-move-out`)).status, 409); // room is full again

  // Rooms list shows occupancy
  const rooms = (await call('GET', '/api/rooms')).body;
  assert.deepEqual([rooms[0].occupied, rooms[0].capacity], [2, 2]);

  // Yearly report (tenants per month + revenue)
  const year = (await call('GET', '/api/reports/yearly?year=2026')).body;
  const [jan26, feb26, mar26, apr26] = year.months;
  assert.deepEqual([jan26.activeTenants, jan26.moveIns, jan26.collected, jan26.outstanding], [1, 1, 3000, 0]);
  assert.deepEqual([feb26.activeTenants, feb26.moveIns, feb26.moveOuts, feb26.collected, feb26.outstanding], [2, 1, 1, 3000, 3000]);
  assert.deepEqual([mar26.activeTenants, mar26.collected, mar26.outstanding], [2, 0, 6500]); // Ana 3500 + Cy 3000
  assert.deepEqual([apr26.isFuture, apr26.outstanding], [true, 0]);
  assert.equal(year.totals.collected, 6000);
  assert.equal((await call('GET', '/api/reports/yearly?year=abc')).status, 400);

  // Dashboard
  const dash = (await call('GET', '/api/reports/dashboard')).body;
  assert.equal(dash.period, '2026-03');
  assert.equal(dash.activeTenants, 2);
  assert.equal(dash.totalBeds, 2);
  assert.equal(dash.monthExpected, 6500);
  assert.equal(dash.allTimeRevenue, 6000);
  assert.equal(dash.owing[0].fullName, 'Ana');
  assert.equal(dash.owing[0].balanceDue, 6500);

  // Deleting a payment and a tenant cleans up after itself
  assert.equal((await call('DELETE', `/api/payments/${p1.body.id}`)).status, 200);
  assert.equal((await call('DELETE', `/api/payments/${p1.body.id}`)).status, 404);
  assert.equal((await call('DELETE', `/api/rooms/${room.body.id}`)).status, 409); // still has tenants
  assert.equal((await call('DELETE', `/api/tenants/${ana.body.id}`)).status, 200);
  assert.equal((await call('GET', `/api/tenants/${ana.body.id}`)).status, 404);
  const payments = (await call('GET', '/api/payments')).body;
  assert.ok(payments.every((p) => p.tenantId !== ana.body.id));
});

test('renaming a room updates the name shown on its tenants', async (t) => {
  const { call, close } = setup();
  t.after(close);
  const room = (await call('POST', '/api/rooms', { name: 'A1', capacity: 2, monthlyRate: 1000 })).body;
  const tenant = (await call('POST', '/api/tenants', { fullName: 'Zed', roomId: room.id, moveInDate: '2026-03-01' })).body;
  assert.equal((await call('PUT', `/api/rooms/${room.id}`, { capacity: 0 })).status, 400);
  assert.equal((await call('PUT', `/api/rooms/${room.id}`, { name: 'Room A1' })).status, 200);
  assert.equal((await call('GET', `/api/tenants/${tenant.id}`)).body.tenant.roomName, 'Room A1');
});

test('demo seed data produces a sensible dashboard', async (t) => {
  const { db, call, close } = setup();
  t.after(close);
  const result = await seedDemoData(db, { nowPeriod: currentPeriod(NOW, TZ), today: () => todayDate(NOW, TZ) });
  assert.deepEqual(result, { rooms: 4, tenants: 7 });
  await assert.rejects(() => seedDemoData(db, { nowPeriod: '2026-03', today: () => '2026-03-15' }), /empty database/);

  const dash = (await call('GET', '/api/reports/dashboard')).body;
  assert.equal(dash.activeTenants, 6);
  assert.equal(dash.totalBeds, 12);
  assert.ok(dash.allTimeRevenue > 0);
  assert.ok(dash.owingCount >= 3); // Ana (2 months), Liza, Carlo (half paid)
  const march = (await call('GET', '/api/payments/monthly?period=2026-03')).body;
  assert.equal(march.rows.length, 6);
  assert.ok(march.rows.some((r) => r.status === 'partial'));
});
