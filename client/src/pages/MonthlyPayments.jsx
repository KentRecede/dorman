import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAsync } from '../hooks/useAsync.js';
import PaymentFormModal from '../components/PaymentFormModal.jsx';
import { EmptyState, ErrorBox, Loading, PageHeader, PaymentChip, RoomTag, StatTile, StatusBadge, TenantBadge } from '../components/ui.jsx';
import { addMonths, dateLabel, isPeriod, money, monthLabel, thisPeriod } from '../utils/format.js';
import { downloadCsv } from '../utils/csv.js';

export default function MonthlyPayments() {
  const [params, setParams] = useSearchParams();
  const period = isPeriod(params.get('period')) ? params.get('period') : thisPeriod();
  const setPeriod = (p) => setParams({ period: p }, { replace: true });

  const { data, error, reload } = useAsync(() => api.get(`/payments/monthly?period=${period}`), [period]);
  const [filter, setFilter] = useState('all');
  const [paying, setPaying] = useState(null);

  const ready = data && data.period === period;
  const rows = ready
    ? data.rows.filter((r) => (filter === 'all' ? true : filter === 'owing' ? r.status === 'unpaid' || r.status === 'partial' : r.status === 'paid'))
    : [];

  function exportCsv() {
    downloadCsv(`payments-${period}.csv`, [
      ['Tenant', 'Room', 'Expected', 'Paid', 'Balance', 'Status', 'Last payment'],
      ...data.rows.map((r) => [r.fullName, r.roomName, r.expected, r.paid, r.balance, r.status, r.lastPaymentDate || '']),
    ]);
  }

  return (
    <>
      <PageHeader title="Monthly payments" subtitle="Who has paid, and who still owes, for each month.">
        {ready && data.rows.length > 0 && (
          <button className="btn" onClick={exportCsv}>
            Export CSV
          </button>
        )}
      </PageHeader>

      <div className="toolbar">
        <div className="month-nav">
          <button className="btn icon" onClick={() => setPeriod(addMonths(period, -1))} aria-label="Previous month">
            ‹
          </button>
          <input
            type="month"
            value={period}
            onChange={(e) => isPeriod(e.target.value) && setPeriod(e.target.value)}
            aria-label="Month"
            pattern="\d{4}-\d{2}"
          />
          <button className="btn icon" onClick={() => setPeriod(addMonths(period, 1))} aria-label="Next month">
            ›
          </button>
          {period !== thisPeriod() && (
            <button className="btn" onClick={() => setPeriod(thisPeriod())}>
              This month
            </button>
          )}
        </div>
        <div className="tabs" role="tablist" aria-label="Show">
          {[
            ['all', 'Everyone'],
            ['owing', 'Owing'],
            ['paid', 'Paid'],
          ].map(([value, label]) => (
            <button key={value} role="tab" aria-selected={filter === value} className={filter === value ? 'tab on' : 'tab'} onClick={() => setFilter(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <ErrorBox error={error} onRetry={reload} />
      {!error && !data && <Loading />}

      {ready && (
        <>
          <h2 className="month-title">{monthLabel(period)}</h2>
          <div className="stats">
            <StatTile label="Tenants billed" value={data.totals.tenants} />
            <StatTile label="Expected" value={money(data.totals.expected)} />
            <StatTile label="Collected" value={money(data.totals.collected)} />
            <StatTile label="Still unpaid" value={money(data.totals.outstanding)} />
          </div>

          {data.rows.length === 0 ? (
            <EmptyState title={`Nobody was living here in ${monthLabel(period)}`}>
              Add tenants from the <Link to="/tenants">Tenants</Link> page.
            </EmptyState>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Tenant</th>
                    <th>Room</th>
                    <th className="r">Expected</th>
                    <th className="r">Paid</th>
                    <th className="r">Balance</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.tenantId}>
                      <td>
                        <Link to={`/tenants/${r.tenantId}`}>{r.fullName}</Link>{' '}
                        {r.tenantStatus !== 'active' && <TenantBadge status={r.tenantStatus} />}
                        {r.payments.length > 0 && (
                          <div className="chips">
                            {r.payments.map((p) => (
                              <PaymentChip key={p.id} payment={p} onChanged={reload} />
                            ))}
                          </div>
                        )}
                      </td>
                      <td>
                        <RoomTag name={r.roomName} />
                      </td>
                      <td className="r num">{money(r.expected)}</td>
                      <td className="r num">{money(r.paid)}</td>
                      <td className={r.balance > 0 && r.status !== 'upcoming' ? 'r num bad-text' : 'r num'}>
                        {r.balance < 0 ? `${money(-r.balance)} credit` : money(r.balance)}
                      </td>
                      <td>
                        <StatusBadge status={r.status} />
                        {r.lastPaymentDate && <div className="sub muted">Last paid {dateLabel(r.lastPaymentDate)}</div>}
                      </td>
                      <td className="r">
                        <button className={r.status === 'paid' ? 'btn small' : 'btn small primary'} onClick={() => setPaying(r)}>
                          Record payment
                        </button>
                      </td>
                    </tr>
                  ))}
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan="7" className="muted center">
                        No tenants match this filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {paying && (
        <PaymentFormModal
          tenant={{ id: paying.tenantId, fullName: paying.fullName }}
          period={period}
          suggestedAmount={paying.balance > 0 ? paying.balance : ''}
          onClose={() => setPaying(null)}
          onSaved={() => {
            setPaying(null);
            reload();
          }}
        />
      )}
    </>
  );
}
