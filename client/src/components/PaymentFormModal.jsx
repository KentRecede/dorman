import { useState } from 'react';
import { api } from '../api.js';
import Modal from './Modal.jsx';
import { CURRENCY, METHOD_LABELS, isPeriod, monthLabel, todayDate } from '../utils/format.js';

/** Record a payment for one tenant and one billing month. */
export default function PaymentFormModal({ tenant, period, suggestedAmount, onClose, onSaved }) {
  const [form, setForm] = useState({
    period,
    amount: suggestedAmount ? String(suggestedAmount) : '',
    paidDate: todayDate(),
    method: 'cash',
    reference: '',
    notes: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!isPeriod(form.period)) {
      setError('Pick the month this payment is for');
      return;
    }
    setBusy(true);
    try {
      await api.post('/payments', {
        tenantId: tenant.id,
        period: form.period,
        amount: Number(form.amount),
        paidDate: form.paidDate,
        method: form.method,
        reference: form.reference,
        notes: form.notes,
      });
      onSaved();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal title={`Record payment: ${tenant.fullName}`} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <div className="row">
          <label>
            Payment is for
            <input type="month" value={form.period} onChange={set('period')} pattern="\d{4}-\d{2}" placeholder="YYYY-MM" required />
            {isPeriod(form.period) && <span className="hint">{monthLabel(form.period)}</span>}
          </label>
          <label>
            Amount ({CURRENCY})
            <input type="number" min="0.01" step="0.01" value={form.amount} onChange={set('amount')} required autoFocus />
          </label>
        </div>
        <div className="row">
          <label>
            Date received
            <input type="date" value={form.paidDate} onChange={set('paidDate')} required />
          </label>
          <label>
            Method
            <select value={form.method} onChange={set('method')}>
              {Object.entries(METHOD_LABELS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label>
          Reference (optional)
          <input value={form.reference} onChange={set('reference')} placeholder="Receipt or transaction number" />
        </label>
        <label>
          Notes (optional)
          <input value={form.notes} onChange={set('notes')} />
        </label>
        {error && <p className="form-error">{error}</p>}
        <footer className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save payment'}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
