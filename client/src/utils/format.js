export const CURRENCY = import.meta.env.VITE_CURRENCY_SYMBOL ?? '₱';

export const money = (n) =>
  `${CURRENCY}${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Compact form for chart axes: 1500 -> 1.5K
export const moneyCompact = (n) =>
  `${CURRENCY}${Number(n || 0).toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 })}`;

const pad = (n) => String(n).padStart(2, '0');

export const thisPeriod = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

export const todayDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

export function addMonths(period, n) {
  const [y, m] = period.split('-').map(Number);
  const index = y * 12 + (m - 1) + n;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

export const isPeriod = (value) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '');

export const monthLabel = (period) =>
  new Date(`${period}-01T00:00:00`).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

export const monthShort = (period) =>
  new Date(`${period}-01T00:00:00`).toLocaleDateString('en-US', { month: 'short' });

export const dateLabel = (date) =>
  date
    ? new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    : '—';

export const shortDate = (date) =>
  date ? new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';

export const METHOD_LABELS = {
  cash: 'Cash',
  bank_transfer: 'Bank transfer',
  e_wallet: 'E-wallet',
  check: 'Check',
  other: 'Other',
};
