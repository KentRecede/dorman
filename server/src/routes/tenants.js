import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../utils/http.js';
import { deleteRefs, getOrFail, listAll, withId } from '../utils/store.js';
import { PERIOD_RE, isValidDate, periodOf } from '../utils/periods.js';
import { buildLedger, groupBy } from '../utils/ledger.js';

const dateStr = z.string().refine(isValidDate, 'Use a real date in the format YYYY-MM-DD');
const periodStr = z.string().regex(PERIOD_RE, 'Use the format YYYY-MM');
const text = (max) => z.string().trim().max(max).optional();
const money = z.number().min(0).max(10_000_000);
const looksLikeEmail = (v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

const fields = {
  fullName: z.string().trim().min(1, 'Name is required').max(120),
  phone: text(40),
  email: z.string().trim().refine(looksLikeEmail, 'Enter a valid email address').optional(),
  emergencyContactName: text(120),
  emergencyContactPhone: text(40),
  roomId: z.string().min(1, 'Choose a room'),
  monthlyRate: money,
  moveInDate: dateStr,
  deposit: money,
  notes: text(1000),
};

const createSchema = z.object({ ...fields, monthlyRate: money.optional(), deposit: money.optional() });
const updateSchema = z.object(fields).partial().extend({ rateEffectiveFrom: periodStr.optional() });
const moveOutSchema = z.object({ moveOutDate: dateStr, notes: text(500) });
const noteSchema = z.object({ text: z.string().trim().min(1, 'Write a note first').max(1000), date: dateStr.optional() });

export default function tenantsRouter({ db, nowPeriod, today }) {
  const router = Router();

  async function activeCountInRoom(roomId, excludeTenantId) {
    const snap = await db.collection('tenants').where('roomId', '==', roomId).get();
    return snap.docs.filter((d) => d.id !== excludeTenantId && d.data().status === 'active').length;
  }

  async function addEvent(tenantId, event) {
    await db
      .collection('tenants')
      .doc(tenantId)
      .collection('events')
      .add({ date: today(), details: '', ...event, createdAt: new Date().toISOString() });
  }

  // ---- List (with each tenant's balance) ---------------------------------
  router.get('/', async (req, res) => {
    const status = req.query.status || 'all'; // active | former | all
    const [tenants, payments] = await Promise.all([listAll(db, 'tenants'), listAll(db, 'payments')]);
    const byTenant = groupBy(payments, (p) => p.tenantId);
    const period = nowPeriod();

    const result = tenants
      .filter((t) => status === 'all' || (status === 'active' ? t.status === 'active' : t.status === 'moved_out'))
      .map((t) => ({ ...t, ...buildLedger(t, byTenant.get(t.id) || [], period).summary }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
    res.json(result);
  });

  // ---- One tenant: profile + month-by-month ledger + history timeline -----
  router.get('/:id', async (req, res) => {
    const tenant = await getOrFail(db, 'tenants', req.params.id, 'Tenant');
    const [paymentSnap, eventSnap] = await Promise.all([
      db.collection('payments').where('tenantId', '==', tenant.id).get(),
      db.collection('tenants').doc(tenant.id).collection('events').get(),
    ]);
    const payments = paymentSnap.docs.map(withId);
    const events = eventSnap.docs
      .map(withId)
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
    const { rows, summary } = buildLedger(tenant, payments, nowPeriod());
    res.json({ tenant, ledger: rows, summary, events });
  });

  // ---- Move a new tenant in ----------------------------------------------
  router.post('/', async (req, res) => {
    const data = createSchema.parse(req.body);
    const room = await getOrFail(db, 'rooms', data.roomId, 'Room');
    if ((await activeCountInRoom(room.id)) >= room.capacity) {
      throw new HttpError(409, `${room.name} is full (${room.capacity} of ${room.capacity} beds taken)`);
    }

    const monthlyRate = data.monthlyRate ?? room.monthlyRate;
    const tenant = {
      fullName: data.fullName,
      phone: data.phone ?? '',
      email: data.email ?? '',
      emergencyContactName: data.emergencyContactName ?? '',
      emergencyContactPhone: data.emergencyContactPhone ?? '',
      notes: data.notes ?? '',
      roomId: room.id,
      roomName: room.name,
      monthlyRate,
      rates: [{ from: periodOf(data.moveInDate), amount: monthlyRate }],
      deposit: data.deposit ?? 0,
      moveInDate: data.moveInDate,
      moveOutDate: null,
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    const ref = await db.collection('tenants').add(tenant);
    await addEvent(ref.id, {
      type: 'move_in',
      date: data.moveInDate,
      title: `Moved into ${room.name}`,
      details: `Monthly rate ${monthlyRate}`,
    });
    res.status(201).json({ id: ref.id, ...tenant });
  });

  // ---- Edit a tenant (room, rate, contact details...) -----------------------
  router.put('/:id', async (req, res) => {
    const tenant = await getOrFail(db, 'tenants', req.params.id, 'Tenant');
    const { rateEffectiveFrom, ...fieldsToSave } = updateSchema.parse(req.body);
    const updates = { ...fieldsToSave };
    const events = [];

    if (tenant.status === 'moved_out') {
      const locked = ['roomId', 'monthlyRate', 'moveInDate'].filter(
        (k) => fieldsToSave[k] !== undefined && fieldsToSave[k] !== tenant[k],
      );
      if (locked.length) {
        throw new HttpError(400, 'A tenant who has moved out can only have contact details, deposit and notes edited');
      }
    }

    if (fieldsToSave.roomId && fieldsToSave.roomId !== tenant.roomId) {
      const room = await getOrFail(db, 'rooms', fieldsToSave.roomId, 'Room');
      if ((await activeCountInRoom(room.id, tenant.id)) >= room.capacity) {
        throw new HttpError(409, `${room.name} is full`);
      }
      updates.roomName = room.name;
      events.push({ type: 'room_change', title: `Moved from ${tenant.roomName} to ${room.name}` });
    }

    if (fieldsToSave.monthlyRate !== undefined && fieldsToSave.monthlyRate !== tenant.monthlyRate) {
      const from = rateEffectiveFrom || nowPeriod();
      const rates = (tenant.rates || []).filter((r) => r.from !== from);
      rates.push({ from, amount: fieldsToSave.monthlyRate });
      rates.sort((a, b) => a.from.localeCompare(b.from));
      updates.rates = rates;
      events.push({
        type: 'rate_change',
        title: `Monthly rate changed from ${tenant.monthlyRate} to ${fieldsToSave.monthlyRate}`,
        details: `Effective ${from}`,
      });
    }

    if (fieldsToSave.moveInDate && fieldsToSave.moveInDate !== tenant.moveInDate) {
      if (tenant.moveOutDate && fieldsToSave.moveInDate > tenant.moveOutDate) {
        throw new HttpError(400, 'Move-in date can\'t be after the move-out date');
      }
      events.push({ type: 'note', title: `Move-in date corrected to ${fieldsToSave.moveInDate}` });
    }

    await db.collection('tenants').doc(tenant.id).update(updates);
    for (const event of events) await addEvent(tenant.id, event);
    res.json({ ...tenant, ...updates });
  });

  // ---- Move out / undo move-out -------------------------------------------
  router.post('/:id/move-out', async (req, res) => {
    const tenant = await getOrFail(db, 'tenants', req.params.id, 'Tenant');
    const { moveOutDate, notes } = moveOutSchema.parse(req.body);
    if (tenant.status !== 'active') throw new HttpError(409, `${tenant.fullName} has already moved out`);
    if (moveOutDate < tenant.moveInDate) {
      throw new HttpError(400, 'Move-out date can\'t be before the move-in date');
    }
    await db.collection('tenants').doc(tenant.id).update({ status: 'moved_out', moveOutDate });
    await addEvent(tenant.id, {
      type: 'move_out',
      date: moveOutDate,
      title: `Moved out of ${tenant.roomName}`,
      details: notes || '',
    });
    res.json({ ...tenant, status: 'moved_out', moveOutDate });
  });

  router.post('/:id/undo-move-out', async (req, res) => {
    const tenant = await getOrFail(db, 'tenants', req.params.id, 'Tenant');
    if (tenant.status !== 'moved_out') throw new HttpError(409, `${tenant.fullName} hasn't moved out`);
    const room = await getOrFail(db, 'rooms', tenant.roomId, 'Original room').catch(() => {
      throw new HttpError(409, 'The room this tenant lived in no longer exists. Add it again first');
    });
    if ((await activeCountInRoom(room.id, tenant.id)) >= room.capacity) {
      throw new HttpError(409, `${room.name} is full now, so the move-out can't be undone`);
    }
    await db.collection('tenants').doc(tenant.id).update({ status: 'active', moveOutDate: null });
    await addEvent(tenant.id, { type: 'note', title: 'Move-out reversed' });
    res.json({ ...tenant, status: 'active', moveOutDate: null });
  });

  // ---- Add a note to the history timeline ---------------------------------
  router.post('/:id/notes', async (req, res) => {
    const tenant = await getOrFail(db, 'tenants', req.params.id, 'Tenant');
    const { text: noteText, date } = noteSchema.parse(req.body);
    await addEvent(tenant.id, { type: 'note', date: date || today(), title: noteText });
    res.status(201).json({ ok: true });
  });

  // ---- Delete a tenant record (for data-entry mistakes) ---------------------
  router.delete('/:id', async (req, res) => {
    const tenant = await getOrFail(db, 'tenants', req.params.id, 'Tenant');
    const tenantRef = db.collection('tenants').doc(tenant.id);
    const [paymentSnap, eventSnap] = await Promise.all([
      db.collection('payments').where('tenantId', '==', tenant.id).get(),
      tenantRef.collection('events').get(),
    ]);
    await deleteRefs(db, [...paymentSnap.docs.map((d) => d.ref), ...eventSnap.docs.map((d) => d.ref), tenantRef]);
    res.json({ ok: true });
  });

  return router;
}
