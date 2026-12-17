import { Router } from 'express';
import { z } from 'zod';
import { HttpError } from '../utils/http.js';
import { ID_RE, getOrFail, listAll, withId } from '../utils/store.js';
import { PERIOD_RE, isValidDate, periodOf } from '../utils/periods.js';
import { monthTotals, monthlyRows, round2 } from '../utils/ledger.js';

const periodStr = z.string().regex(PERIOD_RE, 'Use the format YYYY-MM');

export const PAYMENT_METHODS = ['cash', 'bank_transfer', 'e_wallet', 'check', 'other'];

const paymentSchema = z.object({
  tenantId: z.string().regex(ID_RE, 'Choose a tenant'),
  period: periodStr,
  amount: z.number().min(0.01, 'Amount must be more than 0').max(10_000_000),
  paidDate: z.string().refine(isValidDate, 'Use a real date in the format YYYY-MM-DD').optional(),
  method: z.enum(PAYMENT_METHODS).default('cash'),
  reference: z.string().trim().max(100).optional(),
  notes: z.string().trim().max(500).optional(),
});

export default function paymentsRouter({ db, nowPeriod, today }) {
  const router = Router();

  // Everyone who lived here in a given month, with expected / paid / balance.
  // This powers the "Monthly payments" page.
  router.get('/monthly', async (req, res) => {
    const period = periodStr.parse(req.query.period ?? nowPeriod());
    const [tenants, paymentSnap] = await Promise.all([
      listAll(db, 'tenants'),
      db.collection('payments').where('period', '==', period).get(),
    ]);
    const payments = paymentSnap.docs.map(withId);
    const rows = monthlyRows(tenants, payments, period, nowPeriod());
    res.json({ period, rows, totals: monthTotals(rows, payments, period, nowPeriod()) });
  });

  // Plain list of payments, newest first. Optional ?tenantId= or ?period= filters.
  router.get('/', async (req, res) => {
    let query = db.collection('payments');
    if (req.query.tenantId) query = query.where('tenantId', '==', String(req.query.tenantId));
    else if (req.query.period) query = query.where('period', '==', String(req.query.period));
    const snap = await query.get();
    const limit = Math.min(Number(req.query.limit) || 100, 500);
    const payments = snap.docs
      .map(withId)
      .sort((a, b) => b.paidDate.localeCompare(a.paidDate) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
    res.json(payments);
  });

  router.post('/', async (req, res) => {
    const data = paymentSchema.parse(req.body);
    const tenant = await getOrFail(db, 'tenants', data.tenantId, 'Tenant');

    if (data.period < periodOf(tenant.moveInDate)) {
      throw new HttpError(400, `${tenant.fullName} moved in on ${tenant.moveInDate}, so a payment can't be for an earlier month`);
    }
    if (tenant.moveOutDate && data.period > periodOf(tenant.moveOutDate)) {
      throw new HttpError(400, `${tenant.fullName} moved out on ${tenant.moveOutDate}, so a payment can't be for a later month`);
    }

    const payment = {
      tenantId: tenant.id,
      tenantName: tenant.fullName,
      period: data.period,
      amount: round2(data.amount),
      paidDate: data.paidDate || today(),
      method: data.method,
      reference: data.reference ?? '',
      notes: data.notes ?? '',
      createdAt: new Date().toISOString(),
    };
    const ref = await db.collection('payments').add(payment);
    res.status(201).json({ id: ref.id, ...payment });
  });

  router.delete('/:id', async (req, res) => {
    const payment = await getOrFail(db, 'payments', req.params.id, 'Payment');
    await db.collection('payments').doc(payment.id).delete();
    res.json({ ok: true });
  });

  return router;
}
