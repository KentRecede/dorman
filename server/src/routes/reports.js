import { Router } from 'express';
import { z } from 'zod';
import { listAll, withId } from '../utils/store.js';
import { buildLedger, groupBy, monthTotals, monthlyRows, sum, yearlyReport } from '../utils/ledger.js';

const yearSchema = z.coerce.number().int().min(2000).max(2100);

export default function reportsRouter({ db, nowPeriod }) {
  const router = Router();

  // Numbers for the dashboard cards.
  router.get('/dashboard', async (req, res) => {
    const period = nowPeriod();
    const [rooms, tenants, payments] = await Promise.all([
      listAll(db, 'rooms'),
      listAll(db, 'tenants'),
      listAll(db, 'payments'),
    ]);

    const thisMonthPayments = payments.filter((p) => p.period === period);
    const rows = monthlyRows(tenants, thisMonthPayments, period, period);
    const month = monthTotals(rows, thisMonthPayments, period, period);

    const byTenant = groupBy(payments, (p) => p.tenantId);
    const owing = tenants
      .map((t) => ({ tenant: t, ...buildLedger(t, byTenant.get(t.id) || [], period).summary }))
      .filter((x) => x.balanceDue > 0)
      .map((x) => ({
        id: x.tenant.id,
        fullName: x.tenant.fullName,
        roomName: x.tenant.roomName,
        status: x.tenant.status,
        balanceDue: x.balanceDue,
        unpaidMonths: x.unpaidMonths,
      }))
      .sort((a, b) => b.balanceDue - a.balanceDue);

    const recentPayments = [...payments]
      .sort((a, b) => b.paidDate.localeCompare(a.paidDate) || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 8);

    res.json({
      period,
      activeTenants: tenants.filter((t) => t.status === 'active').length,
      totalBeds: rooms.reduce((n, r) => n + r.capacity, 0),
      monthExpected: month.expected,
      monthCollected: month.collected,
      monthOutstanding: month.outstanding,
      totalOutstanding: sum(owing, (x) => x.balanceDue),
      allTimeRevenue: sum(payments, (p) => p.amount),
      owing: owing.slice(0, 8),
      owingCount: owing.length,
      recentPayments,
    });
  });

  // Tenants per month and revenue per month for one year.
  router.get('/yearly', async (req, res) => {
    const year = yearSchema.parse(req.query.year ?? nowPeriod().slice(0, 4));
    const [tenants, paymentSnap] = await Promise.all([
      listAll(db, 'tenants'),
      db
        .collection('payments')
        .where('period', '>=', `${year}-01`)
        .where('period', '<=', `${year}-12`)
        .get(),
    ]);
    const payments = paymentSnap.docs.map(withId);
    res.json(yearlyReport(tenants, payments, year, nowPeriod()));
  });

  return router;
}
