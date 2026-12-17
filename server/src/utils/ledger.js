// All the money math lives here, as plain functions with no database calls,
// so it is easy to read and easy to test.
//
// How billing works:
//  - A tenant is billed their monthly rate for every month from the month they
//    moved in up to the month they moved out (or up to the current month while
//    they still live here). A full month is billed even for a partial month.
//  - Payments are recorded against a billing month ("period"). A month can have
//    several payments (partial payments are fine).
//  - A tenant's rate can change over time. `tenant.rates` is a list of
//    { from: "YYYY-MM", amount } so old months keep the rate they had.

import { addMonths, monthsBetween, periodOf } from './periods.js';

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const sum = (list, pick) => round2(list.reduce((total, item) => total + pick(item), 0));

export function groupBy(list, keyFn) {
  const map = new Map();
  for (const item of list) {
    const key = keyFn(item);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

/** The monthly rate that applied to this tenant in a given month. */
export function rateFor(tenant, period) {
  const rates = tenant.rates?.length
    ? [...tenant.rates].sort((a, b) => a.from.localeCompare(b.from))
    : [{ from: '0000-00', amount: Number(tenant.monthlyRate) || 0 }];
  let amount = rates[0].amount;
  for (const r of rates) {
    if (r.from <= period) amount = r.amount;
  }
  return amount;
}

/** Was this tenant living here (and therefore billable) in that month? */
export function isOccupying(tenant, period) {
  const start = periodOf(tenant.moveInDate);
  const end = tenant.moveOutDate ? periodOf(tenant.moveOutDate) : null;
  return start <= period && (end === null || period <= end);
}

export const expectedFor = (tenant, period) => (isOccupying(tenant, period) ? rateFor(tenant, period) : 0);

/** paid | partial | unpaid | upcoming (a future month with nothing paid yet) */
export function statusFor(expected, paid, period, nowPeriod) {
  if (paid >= expected) return 'paid';
  if (paid > 0) return 'partial';
  return period > nowPeriod ? 'upcoming' : 'unpaid';
}

const byPaidDate = (a, b) => a.paidDate.localeCompare(b.paidDate) || (a.createdAt || '').localeCompare(b.createdAt || '');

/**
 * Month-by-month statement for one tenant.
 * Returns { rows, summary }. `summary.balanceDue` is what they owe as of the
 * current month (future months are never counted as owed).
 */
export function buildLedger(tenant, payments, nowPeriod) {
  const byPeriod = groupBy(payments, (p) => p.period);
  const paidPeriods = [...byPeriod.keys()].sort();

  const moveInPeriod = periodOf(tenant.moveInDate);
  const start = paidPeriods.length && paidPeriods[0] < moveInPeriod ? paidPeriods[0] : moveInPeriod;

  let end = tenant.moveOutDate
    ? periodOf(tenant.moveOutDate)
    : nowPeriod > moveInPeriod
      ? nowPeriod
      : moveInPeriod;
  const lastPaid = paidPeriods[paidPeriods.length - 1];
  if (lastPaid && lastPaid > end) end = lastPaid; // advance payments

  const rows = monthsBetween(start, end).map((period) => {
    const list = (byPeriod.get(period) || []).slice().sort(byPaidDate);
    const expected = expectedFor(tenant, period);
    const paid = sum(list, (p) => p.amount);
    return {
      period,
      expected,
      paid,
      balance: round2(expected - paid),
      status: statusFor(expected, paid, period, nowPeriod),
      payments: list,
    };
  });

  const toDate = rows.filter((r) => r.period <= nowPeriod);
  const owing = toDate.filter((r) => r.balance > 0);
  return {
    rows,
    summary: {
      totalExpected: sum(toDate, (r) => r.expected),
      totalPaid: sum(rows, (r) => r.paid),
      balanceDue: sum(owing, (r) => r.balance),
      unpaidMonths: owing.length,
    },
  };
}

/** One row per tenant who lived here in `period`, with what they owe and paid. */
export function monthlyRows(tenants, payments, period, nowPeriod) {
  const byTenant = groupBy(payments, (p) => p.tenantId);
  return tenants
    .filter((t) => isOccupying(t, period))
    .map((t) => {
      const list = (byTenant.get(t.id) || []).slice().sort(byPaidDate);
      const expected = rateFor(t, period);
      const paid = sum(list, (p) => p.amount);
      return {
        tenantId: t.id,
        fullName: t.fullName,
        roomName: t.roomName,
        tenantStatus: t.status,
        expected,
        paid,
        balance: round2(expected - paid),
        status: statusFor(expected, paid, period, nowPeriod),
        lastPaymentDate: list.length ? list[list.length - 1].paidDate : null,
        payments: list,
      };
    })
    .sort((a, b) => a.fullName.localeCompare(b.fullName));
}

export function monthTotals(rows, payments, period, nowPeriod) {
  return {
    tenants: rows.length,
    expected: sum(rows, (r) => r.expected),
    collected: sum(payments, (p) => p.amount),
    // A month that hasn't started yet can't be overdue.
    outstanding: period <= nowPeriod ? sum(rows, (r) => Math.max(0, r.balance)) : 0,
  };
}

/** Twelve months of tenants / revenue numbers for the Reports page. */
export function yearlyReport(tenants, payments, year, nowPeriod) {
  const months = [];
  for (let m = 1; m <= 12; m += 1) {
    const period = `${year}-${String(m).padStart(2, '0')}`;
    const monthPayments = payments.filter((p) => p.period === period);
    const rows = monthlyRows(tenants, monthPayments, period, nowPeriod);
    const totals = monthTotals(rows, monthPayments, period, nowPeriod);
    months.push({
      period,
      isFuture: period > nowPeriod,
      activeTenants: totals.tenants,
      moveIns: tenants.filter((t) => periodOf(t.moveInDate) === period).length,
      moveOuts: tenants.filter((t) => t.moveOutDate && periodOf(t.moveOutDate) === period).length,
      expected: totals.expected,
      collected: totals.collected,
      outstanding: totals.outstanding,
    });
  }
  return {
    year,
    months,
    totals: {
      expected: sum(months, (m) => m.expected),
      collected: sum(months, (m) => m.collected),
      outstanding: sum(months, (m) => m.outstanding),
      moveIns: months.reduce((n, m) => n + m.moveIns, 0),
      moveOuts: months.reduce((n, m) => n + m.moveOuts, 0),
    },
  };
}

export { addMonths };
