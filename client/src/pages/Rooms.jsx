import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAsync } from '../hooks/useAsync.js';
import RoomFormModal from '../components/RoomFormModal.jsx';
import { EmptyState, ErrorBox, Loading, PageHeader, RoomTag } from '../components/ui.jsx';
import { money } from '../utils/format.js';

export default function Rooms() {
  const { data, error, reload } = useAsync(() => api.get('/rooms'), []);
  const [editing, setEditing] = useState(null); // a room, or 'new'

  async function remove(room) {
    if (!window.confirm(`Delete ${room.name}? This can't be undone.`)) return;
    try {
      await api.del(`/rooms/${room.id}`);
      reload();
    } catch (err) {
      window.alert(err.message);
    }
  }

  const beds = data ? data.reduce((n, r) => n + r.capacity, 0) : 0;
  const taken = data ? data.reduce((n, r) => n + r.occupied, 0) : 0;

  return (
    <>
      <PageHeader title="Rooms" subtitle={data && data.length ? `${taken} of ${beds} beds taken across ${data.length} rooms.` : 'The rooms and beds you rent out.'}>
        <button className="btn primary" onClick={() => setEditing('new')}>
          Add room
        </button>
      </PageHeader>

      <ErrorBox error={error} onRetry={reload} />
      {!error && !data && <Loading />}

      {data &&
        (data.length === 0 ? (
          <EmptyState title="No rooms yet">Add your first room, then move tenants into it.</EmptyState>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Room</th>
                  <th>Beds</th>
                  <th className="r">Rate per tenant</th>
                  <th>Living here</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.map((room) => (
                  <tr key={room.id}>
                    <td>
                      <RoomTag name={room.name} />
                      {room.notes && <div className="sub muted">{room.notes}</div>}
                    </td>
                    <td>
                      <span className="beds" aria-hidden="true">
                        {Array.from({ length: Math.min(room.capacity, 12) }, (_, i) => (
                          <i key={i} className={i < room.occupied ? 'on' : ''} />
                        ))}
                      </span>
                      <span className="beds-text">
                        {room.occupied} of {room.capacity} taken
                      </span>
                    </td>
                    <td className="r num">{money(room.monthlyRate)}</td>
                    <td>
                      {room.tenants.length === 0 ? (
                        <span className="muted">Empty</span>
                      ) : (
                        room.tenants.map((t, i) => (
                          <span key={t.id}>
                            {i > 0 && ', '}
                            <Link to={`/tenants/${t.id}`}>{t.fullName}</Link>
                          </span>
                        ))
                      )}
                    </td>
                    <td className="r actions">
                      <button className="btn small" onClick={() => setEditing(room)}>
                        Edit
                      </button>
                      <button className="btn small ghost-danger" onClick={() => remove(room)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

      {editing && (
        <RoomFormModal
          room={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </>
  );
}
