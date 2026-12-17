import test from 'node:test';
import assert from 'node:assert/strict';
import { addMonths, currentPeriod, isValidDate, monthsBetween, todayDate } from '../src/utils/periods.js';
import { buildLedger, isOccupying, monthlyRows, rateFor, statusFor, yearlyReport } from '../src/utils/ledger.js';

const tenant = (overrides = {}) => ({
  id: 't1',
  fullName: 'Test Tenant',
  roomName: 'Room 1',
  status: 'active',
  moveInDate: '2026-01-10',
  moveOutDate: null,
  monthlyRate: 3000,
  rates: [{ from: '2026-01', amount: 3000 }],
  ...overrides,
});
const pay = (period, amount, paidDate = `${period}-05`) => ({ tenantId: 't1', period, amount, paidDate });

test('period helpers', () => {
  assert.equal(addMonths('2026-11', 3), '2027-02');
  assert.equal(addMonths('2026-01', -1), '2025-12');
  assert.deepEqual(monthsBetween('2026-11', '2027-01'), ['2026-11', '2026-12', '2027-01']);
  assert.deepEqual(monthsBetween('2026-05', '2026-04'), []);
  assert.equal(isValidDate('2026-02-30'), false);
  assert.equal(isValidDate('2026-02-28'), true);
});

test('current period follows the dorm time zone, not the server clock', () => {
  // 17:00 UTC on 31 Dec is already 1 Jan in Manila (UTC+8).
  const instant = new Date('2026-12-31T17:00:00Z');
  assert.equal(currentPeriod(instant, 'Asia/Manila'), '2027-01');
  assert.equal(todayDate(instant, 'Asia/Manila'), '2027-01-01');
  assert.equal(currentPeriod(instant, 'UTC'), '2026-12');
});

test('rate changes only affect months from their effective date', () => {
  const t = tenant({ rates: [{ from: '2026-01', amount: 3000 }, { from: '2026-04', amount: 3500 }] });
  assert.equal(rateFor(t, '2026-03'), 3000);
  assert.equal(rateFor(t, '2026-04'), 3500);
  assert.equal(rateFor(t, '2025-12'), 3000); // before first entry falls back to the first rate
});

test('occupancy covers the move-in month through the move-out month', () => {
  const t = tenant({ moveOutDate: '2026-03-20', status: 'moved_out' });
  assert.equal(isOccupying(t, '2025-12'), false);
  assert.equal(isOccupying(t, '2026-01'), true);
  assert.equal(isOccupying(t, '2026-03'), true);
  assert.equal(isOccupying(t, '2026-04'), false);
});

test('statusFor', () => {
  assert.equal(statusFor(3000, 3000, '2026-03', '2026-03'), 'paid');
  assert.equal(statusFor(3000, 4000, '2026-03', '2026-03'), 'paid');
  assert.equal(statusFor(3000, 1000, '2026-03', '2026-03'), 'partial');
  assert.equal(statusFor(3000, 0, '2026-03', '2026-03'), 'unpaid');
  assert.equal(statusFor(3000, 0, '2026-04', '2026-03'), 'upcoming');
});

test('ledger: balance counts unpaid months up to now, never future months', () => {
  const { rows, summary } = buildLedger(tenant(), [pay('2026-01', 3000), pay('2026-02', 1000)], '2026-04');
  assert.deepEqual(rows.map((r) => [r.period, r.status]), [
    ['2026-01', 'paid'],
    ['2026-02', 'partial'],
    ['2026-03', 'unpaid'],
    ['2026-04', 'unpaid'],
  ]);
  assert.equal(summary.balanceDue, 2000 + 3000 + 3000);
  assert.equal(summary.unpaidMonths, 3);
  assert.equal(summary.totalPaid, 4000);
});

test('ledger: an advance payment shows up as a paid future month', () => {
  const { rows, summary } = buildLedger(tenant(), [pay('2026-01', 3000), pay('2026-02', 3000)], '2026-01');
  assert.equal(rows.at(-1).period, '2026-02');
  assert.equal(rows.at(-1).status, 'paid');
  assert.equal(summary.balanceDue, 0);
});

test('ledger: a tenant who moved out stops being billed', () => {
  const t = tenant({ moveOutDate: '2026-02-15', status: 'moved_out' });
  const { rows, summary } = buildLedger(t, [pay('2026-01', 3000)], '2026-06');
  assert.deepEqual(rows.map((r) => r.period), ['2026-01', '2026-02']);
  assert.equal(summary.balanceDue, 3000);
});

test('monthly rows and yearly report', () => {
  const a = tenant({ id: 't1', fullName: 'Ana' });
  const b = tenant({ id: 't2', fullName: 'Ben', moveInDate: '2026-02-01', moveOutDate: '2026-02-20', status: 'moved_out', rates: [{ from: '2026-02', amount: 2000 }] });
  const payments = [pay('2026-01', 3000), { tenantId: 't2', period: '2026-02', amount: 2000, paidDate: '2026-02-03' }];

  const feb = monthlyRows([a, b], payments.filter((p) => p.period === '2026-02'), '2026-02', '2026-03');
  assert.deepEqual(feb.map((r) => [r.fullName, r.expected, r.paid, r.status]), [
    ['Ana', 3000, 0, 'unpaid'],
    ['Ben', 2000, 2000, 'paid'],
  ]);

  const report = yearlyReport([a, b], payments, 2026, '2026-03');
  const [jan, febRow, mar, apr] = report.months;
  assert.deepEqual([jan.activeTenants, jan.collected, jan.outstanding], [1, 3000, 0]);
  assert.deepEqual([febRow.activeTenants, febRow.moveIns, febRow.moveOuts, febRow.collected, febRow.outstanding], [2, 1, 1, 2000, 3000]);
  assert.deepEqual([mar.activeTenants, mar.outstanding, mar.isFuture], [1, 3000, false]);
  assert.deepEqual([apr.isFuture, apr.outstanding], [true, 0]);
  assert.equal(report.totals.collected, 5000);
  assert.equal(report.totals.outstanding, 6000);
});
