import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAsync } from '../hooks/useAsync.js';
import { EmptyState, ErrorBox, Loading, PageHeader, RoomTag, TenantBadge } from '../components/ui.jsx';
import { METHOD_LABELS, dateLabel, money, monthLabel } from '../utils/format.js';

export default function Dashboard() {
  const { data, error, reload } = useAsync(() => api.get('/reports/dashboard'), []);

  if (error) return <ErrorBox error={error} onRetry={reload} />;
  if (!data) return <Loading />;

  const pct = data.monthExpected > 0 ? Math.min(100, Math.round((data.monthCollected / data.monthExpected) * 100)) : 0;
  const label = monthLabel(data.period);

  if (data.totalBeds === 0) {
    return (
      <>
        <PageHeader title="Welcome" subtitle="Three steps to get your dorm on the books." />
        <ol className="onboarding">
          <li>
            <h3>Add your rooms</h3>
            <p>Name each room, set how many beds it has and the monthly rate.</p>
            <Link className="btn primary" to="/rooms">
              Add rooms
            </Link>
          </li>
          <li>
            <h3>Add your tenants</h3>
            <p>Put each tenant in a room with their move-in date.</p>
          </li>
          <li>
            <h3>Record payments</h3>
            <p>Each month, open Monthly payments and record what everyone paid.</p>
          </li>
        </ol>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Dashboard" subtitle={label} />

      <section className="hero">
        <div className="hero-main">
          <div className="stat-label">Collected for {label}</div>
          <div className="hero-figure">{money(data.monthCollected)}</div>
          <div
            className="meter"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Share of this month's rent collected"
          >
            <span style={{ width: `${pct}%` }} />
          </div>
          <p className="muted">
            {pct}% of the {money(data.monthExpected)} expected.{' '}
            <Link to={`/payments?period=${data.period}`}>Open this month</Link>
          </p>
        </div>
        <div className="hero-side">
          <div className="stat">
            <div className="stat-label">Still unpaid this month</div>
            <div className="stat-value">{money(data.monthOutstanding)}</div>
          </div>
          <div className="stat">
            <div className="stat-label">Tenants living here</div>
            <div className="stat-value">{data.activeTenants}</div>
            <div className="stat-note">
              {data.activeTenants} of {data.totalBeds} beds taken
            </div>
          </div>
          <div className="stat">
            <div className="stat-label">Revenue, all time</div>
            <div className="stat-value">{money(data.allTimeRevenue)}</div>
          </div>
        </div>
      </section>

      <div className="two-col">
        <section className="card">
          <h2>Who owes rent</h2>
          {data.owing.length === 0 ? (
            <EmptyState title="Everyone is paid up">Nobody has an unpaid balance right now.</EmptyState>
          ) : (
            <>
              <ul className="list">
                {data.owing.map((t) => (
                  <li key={t.id}>
                    <div>
                      <Link to={`/tenants/${t.id}`}>{t.fullName}</Link>
                      <div className="sub">
                        <RoomTag name={t.roomName} />
                        {t.status !== 'active' && <TenantBadge status={t.status} />}
                        <span className="muted">
                          {t.unpaidMonths} {t.unpaidMonths === 1 ? 'month' : 'months'} unpaid
                        </span>
                      </div>
                    </div>
                    <strong className="num bad-text">{money(t.balanceDue)}</strong>
                  </li>
                ))}
              </ul>
              {data.owingCount > data.owing.length && (
                <p className="muted small">
                  and {data.owingCount - data.owing.length} more.{' '}
                  <Link to="/tenants">See all tenants</Link>
                </p>
              )}
            </>
          )}
        </section>

        <section className="card">
          <h2>Recent payments</h2>
          {data.recentPayments.length === 0 ? (
            <EmptyState title="No payments yet">Record the first one from Monthly payments.</EmptyState>
          ) : (
            <ul className="list">
              {data.recentPayments.map((p) => (
                <li key={p.id}>
                  <div>
                    <Link to={`/tenants/${p.tenantId}`}>{p.tenantName}</Link>
                    <div className="sub muted">
                      {dateLabel(p.paidDate)}, {METHOD_LABELS[p.method] || p.method}, for {monthLabel(p.period)}
                    </div>
                  </div>
                  <strong className="num">{money(p.amount)}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
