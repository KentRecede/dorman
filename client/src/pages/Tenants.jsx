import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAsync } from '../hooks/useAsync.js';
import TenantFormModal from '../components/TenantFormModal.jsx';
import { EmptyState, ErrorBox, Loading, PageHeader, RoomTag, TenantBadge } from '../components/ui.jsx';
import { dateLabel, money } from '../utils/format.js';

export default function Tenants() {
  const tenants = useAsync(() => api.get('/tenants'), []);
  const rooms = useAsync(() => api.get('/rooms'), []);
  const [tab, setTab] = useState('active');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);

  const all = tenants.data || [];
  const counts = {
    active: all.filter((t) => t.status === 'active').length,
    former: all.filter((t) => t.status === 'moved_out').length,
    all: all.length,
  };
  const q = query.trim().toLowerCase();
  const shown = all
    .filter((t) => (tab === 'all' ? true : tab === 'active' ? t.status === 'active' : t.status === 'moved_out'))
    .filter((t) => !q || `${t.fullName} ${t.roomName} ${t.phone}`.toLowerCase().includes(q));

  const noRooms = rooms.data && rooms.data.length === 0;

  return (
    <>
      <PageHeader title="Tenants" subtitle="Everyone who lives here now, and everyone who used to.">
        <button className="btn primary" onClick={() => setAdding(true)} disabled={!rooms.data || noRooms}>
          Add tenant
        </button>
      </PageHeader>

      {noRooms && (
        <p className="notice">
          Add a room before adding tenants. <Link to="/rooms">Go to Rooms</Link>
        </p>
      )}

      <div className="toolbar">
        <div className="tabs" role="tablist" aria-label="Tenants">
          {[
            ['active', 'Living here'],
            ['former', 'Moved out'],
            ['all', 'Everyone'],
          ].map(([value, label]) => (
            <button key={value} role="tab" aria-selected={tab === value} className={tab === value ? 'tab on' : 'tab'} onClick={() => setTab(value)}>
              {label} <span className="count">{counts[value]}</span>
            </button>
          ))}
        </div>
        <input className="search" type="search" placeholder="Search name, room or phone" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search tenants" />
      </div>

      <ErrorBox error={tenants.error} onRetry={tenants.reload} />
      {!tenants.error && !tenants.data && <Loading />}

      {tenants.data &&
        (shown.length === 0 ? (
          <EmptyState title={all.length === 0 ? 'No tenants yet' : 'No tenants match'}>
            {all.length === 0 ? 'Use "Add tenant" to move in your first one.' : 'Try another tab or search.'}
          </EmptyState>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Room</th>
                  <th className="r">Monthly rate</th>
                  <th>Moved in</th>
                  <th>Status</th>
                  <th className="r">Balance due</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <Link to={`/tenants/${t.id}`}>{t.fullName}</Link>
                      {t.phone && <div className="sub muted">{t.phone}</div>}
                    </td>
                    <td>
                      <RoomTag name={t.roomName} />
                    </td>
                    <td className="r num">{money(t.monthlyRate)}</td>
                    <td>{dateLabel(t.moveInDate)}</td>
                    <td>{t.status === 'moved_out' ? (
                        <>
                          <TenantBadge status={t.status} />
                          <div className="sub muted">{dateLabel(t.moveOutDate)}</div>
                        </>
                      ) : (
                        <TenantBadge status={t.status} />
                      )}</td>
                    <td className="r num">
                      {t.balanceDue > 0 ? (
                        <span className="bad-text">
                          {money(t.balanceDue)}
                          <span className="sub muted">
                            {t.unpaidMonths} {t.unpaidMonths === 1 ? 'month' : 'months'}
                          </span>
                        </span>
                      ) : (
                        <span className="good-text">Paid up</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {adding && rooms.data && (
        <TenantFormModal
          rooms={rooms.data}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            tenants.reload();
            rooms.reload();
          }}
        />
      )}
    </>
  );
}
