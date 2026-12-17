import { useState } from 'react';
import { api } from '../api.js';
import Modal from './Modal.jsx';
import { CURRENCY, thisPeriod, todayDate } from '../utils/format.js';

/** Add a tenant, or edit one when `tenant` is passed. */
export default function TenantFormModal({ tenant, rooms, onClose, onSaved }) {
  const editing = Boolean(tenant);
  const former = tenant?.status === 'moved_out';
  const firstRoom = rooms[0];

  const [form, setForm] = useState(() =>
    editing
      ? {
          fullName: tenant.fullName,
          phone: tenant.phone || '',
          email: tenant.email || '',
          emergencyContactName: tenant.emergencyContactName || '',
          emergencyContactPhone: tenant.emergencyContactPhone || '',
          roomId: tenant.roomId,
          monthlyRate: String(tenant.monthlyRate),
          moveInDate: tenant.moveInDate,
          deposit: String(tenant.deposit ?? 0),
          notes: tenant.notes || '',
        }
      : {
          fullName: '',
          phone: '',
          email: '',
          emergencyContactName: '',
          emergencyContactPhone: '',
          roomId: firstRoom?.id || '',
          monthlyRate: firstRoom ? String(firstRoom.monthlyRate) : '',
          moveInDate: todayDate(),
          deposit: '0',
          notes: '',
        },
  );
  const [rateTouched, setRateTouched] = useState(editing);
  const [rateFrom, setRateFrom] = useState(thisPeriod());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const rateChanged = editing && Number(form.monthlyRate) !== tenant.monthlyRate;

  function onRoomChange(e) {
    const room = rooms.find((r) => r.id === e.target.value);
    setForm((f) => ({
      ...f,
      roomId: e.target.value,
      // On a new tenant, follow the room's rate until the user types their own.
      monthlyRate: !rateTouched && room ? String(room.monthlyRate) : f.monthlyRate,
    }));
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (form.monthlyRate === '' || Number.isNaN(Number(form.monthlyRate))) {
      setError('Enter the monthly rate');
      return;
    }
    const payload = {
      fullName: form.fullName,
      phone: form.phone,
      email: form.email,
      emergencyContactName: form.emergencyContactName,
      emergencyContactPhone: form.emergencyContactPhone,
      roomId: form.roomId,
      monthlyRate: Number(form.monthlyRate),
      moveInDate: form.moveInDate,
      deposit: Number(form.deposit || 0),
      notes: form.notes,
    };
    if (rateChanged) payload.rateEffectiveFrom = rateFrom;

    setBusy(true);
    try {
      if (editing) await api.put(`/tenants/${tenant.id}`, payload);
      else await api.post('/tenants', payload);
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={editing ? `Edit ${tenant.fullName}` : 'Add a tenant'} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label>
          Full name
          <input value={form.fullName} onChange={set('fullName')} required autoFocus />
        </label>
        <div className="row">
          <label>
            Phone
            <input value={form.phone} onChange={set('phone')} inputMode="tel" />
          </label>
          <label>
            Email
            <input type="email" value={form.email} onChange={set('email')} />
          </label>
        </div>
        <div className="row">
          <label>
            Emergency contact
            <input value={form.emergencyContactName} onChange={set('emergencyContactName')} placeholder="Name" />
          </label>
          <label>
            Emergency contact phone
            <input value={form.emergencyContactPhone} onChange={set('emergencyContactPhone')} inputMode="tel" />
          </label>
        </div>

        <div className="row">
          <label>
            Room
            <select value={form.roomId} onChange={onRoomChange} required disabled={former}>
              {rooms.map((r) => {
                const full = r.occupied >= r.capacity && r.id !== tenant?.roomId;
                return (
                  <option key={r.id} value={r.id} disabled={full}>
                    {r.name} ({r.occupied} of {r.capacity} beds taken){full ? ', full' : ''}
                  </option>
                );
              })}
            </select>
          </label>
          <label>
            Move-in date
            <input type="date" value={form.moveInDate} onChange={set('moveInDate')} required disabled={former} />
          </label>
        </div>
        <div className="row">
          <label>
            Monthly rate ({CURRENCY})
            <input
              type="number"
              min="0"
              step="0.01"
              value={form.monthlyRate}
              onChange={(e) => {
                setRateTouched(true);
                set('monthlyRate')(e);
              }}
              required
              disabled={former}
            />
          </label>
          <label>
            Deposit ({CURRENCY})
            <input type="number" min="0" step="0.01" value={form.deposit} onChange={set('deposit')} />
          </label>
        </div>
        {rateChanged && (
          <label>
            New rate applies from
            <input type="month" value={rateFrom} onChange={(e) => setRateFrom(e.target.value)} pattern="\d{4}-\d{2}" required />
            <span className="hint">Earlier months keep the old rate.</span>
          </label>
        )}
        <label>
          Notes (optional)
          <textarea rows="2" value={form.notes} onChange={set('notes')} />
        </label>

        {error && <p className="form-error">{error}</p>}
        <footer className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy || !form.roomId}>
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Add tenant'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
