import { useState } from 'react';
import { api } from '../api.js';
import Modal from './Modal.jsx';
import { todayDate } from '../utils/format.js';

export default function MoveOutModal({ tenant, onClose, onSaved }) {
  const [moveOutDate, setMoveOutDate] = useState(todayDate());
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.post(`/tenants/${tenant.id}/move-out`, { moveOutDate, notes });
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={`Move out ${tenant.fullName}`} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <p className="muted">
          Rent is billed up to and including the month of the move-out date. Their payment history stays on file.
        </p>
        <label>
          Move-out date
          <input type="date" value={moveOutDate} min={tenant.moveInDate} onChange={(e) => setMoveOutDate(e.target.value)} required autoFocus />
        </label>
        <label>
          Notes (optional)
          <textarea rows="2" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Reason, deposit returned…" />
        </label>
        {error && <p className="form-error">{error}</p>}
        <footer className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn danger" disabled={busy}>
            {busy ? 'Saving…' : 'Move out'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
