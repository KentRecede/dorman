import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api.js';
import { useAsync } from '../hooks/useAsync.js';
import { ErrorBox, Loading, PageHeader, StatTile } from '../components/ui.jsx';
import { money, moneyCompact, monthLabel, monthShort } from '../utils/format.js';
import { downloadCsv } from '../utils/csv.js';

// Chart colors come from the validated categorical palette (slot 1 blue, slot 2 orange).
const COLORS = { collected: '#257de0', expected: '#f47230', grid: '#e7e7e7', axis: '#c2c2c2', text: '#666666' };

function ChartTooltip({ active, payload, format }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip">
      <div className="chart-tip-title">{payload[0].payload.full}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="chart-tip-row">
          <span className="swatch" style={{ background: p.color || p.fill }} />
          <span>{p.name}</span>
          <strong>{format(p.value)}</strong>
        </div>
      ))}
    </div>
  );
}

function Legend({ items }) {
  return (
    <div className="legend">
      {items.map((i) => (
        <span key={i.label}>
          <span className="swatch" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

const axisProps = {
  tick: { fill: COLORS.text, fontSize: 12 },
  tickLine: false,
};

export default function Reports() {
  const [year, setYear] = useState(new Date().getFullYear());
  const { data, error, reload } = useAsync(() => api.get(`/reports/yearly?year=${year}`), [year]);
  const ready = data && data.year === year;

  const chartData = ready
    ? data.months.map((m) => ({
        label: monthShort(m.period),
        full: monthLabel(m.period),
        collected: m.collected,
        expected: m.expected,
        tenants: m.activeTenants,
      }))
    : [];

  function exportCsv() {
    downloadCsv(`dorm-report-${year}.csv`, [
      ['Month', 'Tenants', 'Move-ins', 'Move-outs', 'Expected', 'Collected', 'Unpaid'],
      ...data.months.map((m) => [m.period, m.activeTenants, m.moveIns, m.moveOuts, m.expected, m.collected, m.outstanding]),
    ]);
  }

  return (
    <>
      <PageHeader title="Reports" subtitle="Tenants and revenue, month by month.">
        {ready && (
          <button className="btn" onClick={exportCsv}>
            Export CSV
          </button>
        )}
      </PageHeader>

      <div className="toolbar">
        <div className="month-nav">
          <button className="btn icon" onClick={() => setYear(year - 1)} aria-label="Previous year">
            ‹
          </button>
          <strong className="year">{year}</strong>
          <button className="btn icon" onClick={() => setYear(year + 1)} aria-label="Next year">
            ›
          </button>
          {year !== new Date().getFullYear() && (
            <button className="btn" onClick={() => setYear(new Date().getFullYear())}>
              This year
            </button>
          )}
        </div>
      </div>

      <ErrorBox error={error} onRetry={reload} />
      {!error && !data && <Loading />}

      {ready && (
        <>
          <section className="hero compact">
            <div className="hero-main">
              <div className="stat-label">Revenue collected in {year}</div>
              <div className="hero-figure">{money(data.totals.collected)}</div>
            </div>
            <div className="hero-side">
              <StatTile label="Expected" value={money(data.totals.expected)} note="Future months count current tenants" />
              <StatTile label="Unpaid so far" value={money(data.totals.outstanding)} />
              <StatTile label="Move-ins and move-outs" value={`${data.totals.moveIns} in, ${data.totals.moveOuts} out`} />
            </div>
          </section>

          <div className="two-col">
            <section className="card">
              <h2>Revenue per month</h2>
              <Legend items={[{ label: 'Collected', color: COLORS.collected }, { label: 'Expected', color: COLORS.expected }]} />
              <figure className="chart" aria-label={`Bar chart of expected and collected revenue for each month of ${year}. The table below has the same numbers.`}>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={chartData} barGap={2} barCategoryGap="28%" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid vertical={false} stroke={COLORS.grid} />
                    <XAxis dataKey="label" axisLine={{ stroke: COLORS.axis }} {...axisProps} />
                    <YAxis width={52} axisLine={false} tickFormatter={moneyCompact} {...axisProps} />
                    <Tooltip content={<ChartTooltip format={money} />} cursor={{ fill: 'rgba(11,11,11,0.04)' }} />
                    <Bar dataKey="collected" name="Collected" fill={COLORS.collected} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                    <Bar dataKey="expected" name="Expected" fill={COLORS.expected} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </figure>
            </section>

            <section className="card">
              <h2>Tenants per month</h2>
              <figure className="chart" aria-label={`Bar chart of how many tenants lived here each month of ${year}. The table below has the same numbers.`}>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={chartData} barCategoryGap="28%" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid vertical={false} stroke={COLORS.grid} />
                    <XAxis dataKey="label" axisLine={{ stroke: COLORS.axis }} {...axisProps} />
                    <YAxis width={32} axisLine={false} allowDecimals={false} {...axisProps} />
                    <Tooltip content={<ChartTooltip format={(v) => `${v} ${v === 1 ? 'tenant' : 'tenants'}`} />} cursor={{ fill: 'rgba(11,11,11,0.04)' }} />
                    <Bar dataKey="tenants" name="Tenants" fill={COLORS.collected} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </figure>
            </section>
          </div>

          <section className="card">
            <h2>Month by month</h2>
            <div className="table-wrap flush">
              <table>
                <thead>
                  <tr>
                    <th>Month</th>
                    <th className="r">Tenants</th>
                    <th className="r">Move-ins</th>
                    <th className="r">Move-outs</th>
                    <th className="r">Expected</th>
                    <th className="r">Collected</th>
                    <th className="r">Unpaid</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.months.map((m) => (
                    <tr key={m.period} className={m.isFuture ? 'future' : undefined}>
                      <td>
                        {monthLabel(m.period)}
                        {m.isFuture && <span className="sub muted">Projected</span>}
                      </td>
                      <td className="r num">{m.activeTenants}</td>
                      <td className="r num">{m.moveIns}</td>
                      <td className="r num">{m.moveOuts}</td>
                      <td className="r num">{money(m.expected)}</td>
                      <td className="r num">{money(m.collected)}</td>
                      <td className={m.outstanding > 0 ? 'r num bad-text' : 'r num'}>{money(m.outstanding)}</td>
                      <td className="r">
                        <Link to={`/payments?period=${m.period}`}>Open</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td>Total {year}</td>
                    <td />
                    <td className="r num">{data.totals.moveIns}</td>
                    <td className="r num">{data.totals.moveOuts}</td>
                    <td className="r num">{money(data.totals.expected)}</td>
                    <td className="r num">{money(data.totals.collected)}</td>
                    <td className="r num">{money(data.totals.outstanding)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
            <p className="muted small">
              Collected counts each payment in the month it was <em>for</em>, not the day it was received. Tenants counts everyone who
              lived here at any point in that month.
            </p>
          </section>
        </>
      )}
    </>
  );
}
