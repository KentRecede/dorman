// Dates are plain strings so they survive JSON and Firestore without surprises:
//   date   = "YYYY-MM-DD"   (move-in date, paid date)
//   period = "YYYY-MM"      (the billing month a payment is for)
// "YYYY-MM" strings sort correctly with normal string comparison.

export const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
export const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_RE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export const periodOf = (dateStr) => dateStr.slice(0, 7);

function partsIn(now, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type) => parts.find((p) => p.type === type).value;
  return { year: get('year'), month: get('month'), day: get('day') };
}

/** The current billing month in the dorm's time zone, e.g. "2026-03". */
export function currentPeriod(now = new Date(), timeZone = 'Asia/Manila') {
  const { year, month } = partsIn(now, timeZone);
  return `${year}-${month}`;
}

/** Today's date in the dorm's time zone, e.g. "2026-03-15". */
export function todayDate(now = new Date(), timeZone = 'Asia/Manila') {
  const { year, month, day } = partsIn(now, timeZone);
  return `${year}-${month}-${day}`;
}

export function addMonths(period, n) {
  const [y, m] = period.split('-').map(Number);
  const index = y * 12 + (m - 1) + n;
  const year = Math.floor(index / 12);
  const month = (index % 12) + 1;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

/** Every period from start to end, inclusive. Empty if start is after end. */
export function monthsBetween(start, end) {
  const out = [];
  for (let p = start; p <= end; p = addMonths(p, 1)) out.push(p);
  return out;
}
