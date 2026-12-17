import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { useAsync } from '../hooks/useAsync.js';
import MoveOutModal from '../components/MoveOutModal.jsx';
import PaymentFormModal from '../components/PaymentFormModal.jsx';
import TenantFormModal from '../components/TenantFormModal.jsx';
import { ErrorBox, Loading, PageHeader, PaymentChip, RoomTag, StatTile, StatusBadge, TenantBadge } from '../components/ui.jsx';
import { dateLabel, money, monthLabel, thisPeriod } from '../utils/format.js';

export default function TenantDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const detail = useAsync(() => api.get(`/tenants/${id}`), [id]);
  const rooms = useAsync(() => api.get('/rooms'), []);
  const [modal, setModal] = useState(null); // { type: 'pay' | 'edit' | 'moveout', ... }
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');

  if (detail.error) return <ErrorBox error={detail.error} onRetry={detail.reload} />;
  if (!detail.data) return <Loading />;

  const { tenant, ledger, summary, events } = detail.data;
  const active = tenant.status === 'active';
  const newestFirst = [...ledger].reverse();

  function openPayment(row) {
    const owing = row || ledger.find((r) => r.period <= thisPeriod() && r.balance > 0);
    setModal({
      type: 'pay',
      period: owing ? owing.period : thisPeriod(),
      amount: owing && owing.balance > 0 ? owing.balance : tenant.monthlyRate,
    });
  }

  function done() {
    setModal(null);
    detail.reload();
    rooms.reload();
  }

  async function act(fn) {
    try {
      await fn();
      detail.reload();
      rooms.reload();
    } catch (err) {
      window.alert(err.message);
    }
  }

  async function addNote(e) {
    e.preventDefault();
    setNoteError('');
    try {
      await api.post(`/tenants/${tenant.id}/notes`, { text: note });
      setNote('');
      detail.reload();
    } catch (err) {
      setNoteError(err.message);
    }
  }

  function undoMoveOut() {
    if (!window.confirm(`Mark ${tenant.fullName} as living here again? Use this only to fix a mistake.`)) return;
    act(() => api.post(`/tenants/${tenant.id}/undo-move-out`));
  }

  async function deleteTenant() {
    if (!window.confirm(`Permanently delete ${tenant.fullName}, all of their payments and their history? This can't be undone.`)) return;
    try {
      await api.del(`/tenants/${tenant.id}`);
      navigate('/tenants');
    } catch (err) {
      window.alert(err.message);
    }
  }

  return (
    <>
      <p className="crumbs">
        <Link to="/tenants">Tenants</Link>
      </p>
      <PageHeader
        title={tenant.fullName}
        subtitle={
          <span className="sub-line">
            <TenantBadge status={tenant.status} /> <RoomTag name={tenant.roomName} />
            <span>
              Moved in {dateLabel(tenant.moveInDate)}
              {tenant.moveOutDate && `, moved out ${dateLabel(tenant.moveOutDate)}`}
            </span>
          </span>
        }
      >
        <button className="btn primary" onClick={() => openPayment()}>
          Record payment
        </button>
        <button className="btn" onClick={() => setModal({ type: 'edit' })}>
          Edit
        </button>
        {active ? (
          <button className="btn" onClick={() => setModal({ type: 'moveout' })}>
            Move out
          </button>
        ) : (
          <button className="btn" onClick={undoMoveOut}>
            Undo move-out
          </button>
        )}
      </PageHeader>

      <div className="stats">
        <StatTile label="Balance due" value={summary.balanceDue > 0 ? money(summary.balanceDue) : 'Paid up'} note={summary.balanceDue > 0 ? `${summary.unpaidMonths} ${summary.unpaidMonths === 1 ? 'month' : 'months'} unpaid` : undefined} />
        <StatTile label="Total paid" value={money(summary.totalPaid)} />
        <StatTile label="Monthly rate" value={money(tenant.monthlyRate)} />
        <StatTile label="Deposit" value={money(tenant.deposit)} />
      </div>

      <section className="card">
          <h2>Payment history</h2>
          <div className="table-wrap flush">
            <table className="ledger">
              <thead>
                <tr>
                  <th>Month</th>
                  <th className="r">Expected</th>
                  <th>Payments</th>
                  <th className="r">Balance</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {newestFirst.map((row) => (
                  <tr key={row.period}>
                    <td>{monthLabel(row.period)}</td>
                    <td className="r num">{money(row.expected)}</td>
                    <td>
                      {row.payments.length === 0 ? (
                        <span className="muted">None</span>
                      ) : (
                        <div className="chips tight">
                          {row.payments.map((p) => (
                            <PaymentChip key={p.id} payment={p} onChanged={detail.reload} />
                          ))}
                        </div>
                      )}
                    </td>
                    <td className={row.balance > 0 && row.status !== 'upcoming' ? 'r num bad-text' : 'r num'}>
                      {row.balance < 0 ? `${money(-row.balance)} credit` : money(row.balance)}
                    </td>
                    <td>
                      <StatusBadge status={row.status} />
                      {row.balance > 0 && (
                        <button className="link-btn tiny" onClick={() => openPayment(row)}>
                          Add payment
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="two-col">
          <section className="card">
            <h2>Details</h2>
            <dl className="facts">
              <dt>Phone</dt>
              <dd>{tenant.phone || '—'}</dd>
              <dt>Email</dt>
              <dd>{tenant.email || '—'}</dd>
              <dt>Emergency contact</dt>
              <dd>
                {tenant.emergencyContactName || tenant.emergencyContactPhone
                  ? `${tenant.emergencyContactName || ''} ${tenant.emergencyContactPhone || ''}`.trim()
                  : '—'}
              </dd>
              {tenant.notes && (
                <>
                  <dt>Notes</dt>
                  <dd>{tenant.notes}</dd>
                </>
              )}
            </dl>
          </section>

          <section className="card">
            <h2>Tenant history</h2>
            <form className="note-form" onSubmit={addNote}>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a note, like “asked for a fan”" aria-label="New note" />
              <button className="btn small" disabled={!note.trim()}>
                Add note
              </button>
            </form>
            {noteError && <p className="form-error">{noteError}</p>}
            <ol className="timeline">
              {events.map((ev) => (
                <li key={ev.id} className={`ev ${ev.type}`}>
                  <div className="ev-date">{dateLabel(ev.date)}</div>
                  <div className="ev-title">{ev.title}</div>
                  {ev.details && <div className="ev-details muted">{ev.details}</div>}
                </li>
              ))}
            </ol>
          </section>
        </div>

      <p className="danger-zone">
        Entered by mistake?{' '}
        <button className="link-btn danger-link" onClick={deleteTenant}>
          Delete this tenant record
        </button>
      </p>

      {modal?.type === 'pay' && (
        <PaymentFormModal tenant={tenant} period={modal.period} suggestedAmount={modal.amount} onClose={() => setModal(null)} onSaved={done} />
      )}
      {modal?.type === 'edit' && rooms.data && <TenantFormModal tenant={tenant} rooms={rooms.data} onClose={() => setModal(null)} onSaved={done} />}
      {modal?.type === 'moveout' && <MoveOutModal tenant={tenant} onClose={() => setModal(null)} onSaved={done} />}
    </>
  );
}
