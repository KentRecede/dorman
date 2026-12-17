import { api } from '../api.js';
import { METHOD_LABELS, dateLabel, money, shortDate } from '../utils/format.js';

export function Loading({ full }) {
  return (
    <div className={full ? 'loading full' : 'loading'} role="status">
      Loading…
    </div>
  );
}

export function ErrorBox({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="error-box" role="alert">
      <div>
        <strong>{error.message}</strong>
        {error.status === 403 && (
          <p>
            Your email isn't on the allowed list. Add it to <code>ADMIN_EMAILS</code> in <code>server/.env</code> and restart the
            server.
          </p>
        )}
      </div>
      {onRetry && (
        <button className="btn small" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <header className="page-header">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      <div className="page-actions">{children}</div>
    </header>
  );
}

export function EmptyState({ title, children }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}

/** A room name drawn as a little key tag. */
export function RoomTag({ name }) {
  if (!name) return <span className="muted">—</span>;
  return <span className="roomtag">{name}</span>;
}

const PAYMENT_STATUS = {
  paid: { icon: '✓', label: 'Paid', tone: 'good' },
  partial: { icon: '◐', label: 'Partial', tone: 'warn' },
  unpaid: { icon: '!', label: 'Unpaid', tone: 'bad' },
  upcoming: { icon: '○', label: 'Upcoming', tone: 'idle' },
};

export function StatusBadge({ status }) {
  const s = PAYMENT_STATUS[status] || PAYMENT_STATUS.upcoming;
  return (
    <span className={`badge ${s.tone}`}>
      <span aria-hidden="true">{s.icon}</span> {s.label}
    </span>
  );
}

export function TenantBadge({ status }) {
  return status === 'active' ? (
    <span className="badge live">Living here</span>
  ) : (
    <span className="badge idle">Moved out</span>
  );
}

export function StatTile({ label, value, note, children }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {note && <div className="stat-note">{note}</div>}
      {children}
    </div>
  );
}

/** One recorded payment, with a small × to delete it. */
export function PaymentChip({ payment, onChanged }) {
  async function remove() {
    if (!window.confirm(`Delete this ${money(payment.amount)} payment from ${dateLabel(payment.paidDate)}?`)) return;
    try {
      await api.del(`/payments/${payment.id}`);
      onChanged();
    } catch (err) {
      window.alert(err.message);
    }
  }
  return (
    <span className="chip">
      <span className="chip-date" title={dateLabel(payment.paidDate)}>{shortDate(payment.paidDate)}</span>
      <span className="chip-method">{METHOD_LABELS[payment.method] || payment.method}</span>
      <strong>{money(payment.amount)}</strong>
      <button className="chip-x" onClick={remove} aria-label={`Delete ${money(payment.amount)} payment`}>
        ×
      </button>
    </span>
  );
}
