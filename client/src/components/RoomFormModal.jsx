import { useState } from 'react';
import { api } from '../api.js';
import Modal from './Modal.jsx';
import { CURRENCY } from '../utils/format.js';

export default function RoomFormModal({ room, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: room?.name ?? '',
    capacity: String(room?.capacity ?? 2),
    monthlyRate: room ? String(room.monthlyRate) : '',
    notes: room?.notes ?? '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (form.monthlyRate === '' || Number.isNaN(Number(form.monthlyRate))) {
      setError('Enter the monthly rate per tenant');
      return;
    }
    const payload = {
      name: form.name,
      capacity: Number(form.capacity),
      monthlyRate: Number(form.monthlyRate),
      notes: form.notes,
    };
    setBusy(true);
    try {
      if (room) await api.put(`/rooms/${room.id}`, payload);
      else await api.post('/rooms', payload);
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={room ? `Edit ${room.name}` : 'Add a room'} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label>
          Room name
          <input value={form.name} onChange={set('name')} placeholder="Room 101" required autoFocus />
        </label>
        <div className="row">
          <label>
            Beds
            <input type="number" min="1" max="50" step="1" value={form.capacity} onChange={set('capacity')} required />
          </label>
          <label>
            Monthly rate per tenant ({CURRENCY})
            <input type="number" min="0" step="0.01" value={form.monthlyRate} onChange={set('monthlyRate')} required />
          </label>
        </div>
        <label>
          Notes (optional)
          <textarea rows="2" value={form.notes} onChange={set('notes')} placeholder="Aircon, own bathroom…" />
        </label>
        {error && <p className="form-error">{error}</p>}
        <footer className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save room'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
