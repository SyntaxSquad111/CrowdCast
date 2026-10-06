import React, { useState, useEffect } from 'react';
import { slotsApi } from '../api';
import { FormField, TextInput, SelectInput } from '../components/ui/FormField';
import Button from '../components/ui/Button';
import Alert from '../components/ui/Alert';
import Badge from '../components/ui/Badge';
import { LoadingState, EmptyState, ErrorState } from '../components/ui/States';
import { formatDate, formatSlotTime, todayString } from '../utils/formatters';
import { runValidations, validateRequired, validatePositiveInt } from '../utils/validators';

const INITIAL_SLOT = {
  date: todayString(), start_time: '10:00', end_time: '11:00', capacity: '100',
};

export default function SlotManage() {
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filterDate, setFilterDate] = useState('');

  const [form, setForm] = useState(INITIAL_SLOT);
  const [formErrors, setFormErrors] = useState({});
  const [creating, setCreating] = useState(false);
  const [createMsg, setCreateMsg] = useState(null);

  async function fetchSlots() {
    setLoading(true);
    setError(null);
    try {
      const res = await slotsApi.list(filterDate || null, true);
      setSlots(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { fetchSlots(); }, [filterDate]);

  function handleChange(e) {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (formErrors[name]) setFormErrors((prev) => ({ ...prev, [name]: null }));
  }

  function validateForm() {
    return runValidations({
      date: () => validateRequired(form.date, 'Date'),
      start_time: () => validateRequired(form.start_time, 'Start time'),
      end_time: () => validateRequired(form.end_time, 'End time'),
      capacity: () => validatePositiveInt(form.capacity, 'Capacity'),
      time_range: () => {
        if (form.start_time && form.end_time && form.end_time <= form.start_time)
          return 'End time must be after start time.';
        return null;
      },
    });
  }

  async function handleCreateSlot(e) {
    e.preventDefault();
    setCreateMsg(null);

    const errs = validateForm();
    if (Object.keys(errs).length > 0) { setFormErrors(errs); return; }

    setCreating(true);
    try {
      await slotsApi.create({
        date: form.date,
        start_time: form.start_time,
        end_time: form.end_time,
        capacity: parseInt(form.capacity, 10),
      });
      setCreateMsg({ type: 'success', text: `Slot created: ${formatDate(form.date)}, ${form.start_time}–${form.end_time}, capacity ${form.capacity}.` });
      setForm(INITIAL_SLOT);
      fetchSlots();
    } catch (err) {
      setCreateMsg({ type: 'error', text: err.message });
    } finally {
      setCreating(false);
    }
  }

  async function handleStatusChange(slotId, newStatus) {
    try {
      await slotsApi.updateStatus(slotId, newStatus);
      fetchSlots();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="page-main">
      <div className="container">
        {/* ── Staff notice ─── */}
        <div className="staff-notice" role="note">
          ⚠ Admin access only — Slot Management
          Changes to slot capacity and status affect live bookings.
        </div>

        <div className="page-header-section">
          <h1 className="page-title">Slot Management</h1>
          <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-2)' }}>
            Create and manage visit time slots. Booked counts update automatically when visitors register.
          </p>
        </div>

        {/* ── Create slot form ─── */}
        <section aria-labelledby="create-slot-heading">
          <h2 id="create-slot-heading" className="section-title" style={{ marginBottom: 'var(--space-5)' }}>
            Create New Slot
          </h2>

          {createMsg && <Alert type={createMsg.type} style={{ marginBottom: 'var(--space-4)' }}>{createMsg.text}</Alert>}

          <form onSubmit={handleCreateSlot} noValidate style={{ maxWidth: 'var(--form-width)' }}>
            <div className="form-section">
              <div className="form-row">
                <FormField label="Date" required id="slot-date" error={formErrors.date}>
                  <TextInput id="slot-date" name="date" type="date" value={form.date}
                    onChange={handleChange} error={formErrors.date} min={todayString()} />
                </FormField>

                <FormField label="Capacity" required id="slot-capacity" error={formErrors.capacity}
                  hint="Maximum number of visitors for this slot.">
                  <TextInput id="slot-capacity" name="capacity" type="number" value={form.capacity}
                    onChange={handleChange} error={formErrors.capacity} min="1" />
                </FormField>
              </div>

              <div className="form-row">
                <FormField label="Start Time" required id="slot-start" error={formErrors.start_time}>
                  <TextInput id="slot-start" name="start_time" type="time" value={form.start_time}
                    onChange={handleChange} error={formErrors.start_time} />
                </FormField>

                <FormField label="End Time" required id="slot-end" error={formErrors.end_time || formErrors.time_range}>
                  <TextInput id="slot-end" name="end_time" type="time" value={form.end_time}
                    onChange={handleChange} error={formErrors.end_time || formErrors.time_range} />
                </FormField>
              </div>
            </div>

            <div className="form-actions">
              <Button type="submit" variant="primary" loading={creating}>
                {creating ? 'Creating…' : 'Create Slot'}
              </Button>
            </div>
          </form>
        </section>

        <hr className="divider" />

        {/* ── Existing slots ─── */}
        <section aria-labelledby="slots-list-heading">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-6)', marginBottom: 'var(--space-5)', flexWrap: 'wrap' }}>
            <h2 id="slots-list-heading" className="section-title">Existing Slots</h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
              <label className="form-label" htmlFor="filter-date" style={{ whiteSpace: 'nowrap' }}>Filter by date</label>
              <TextInput id="filter-date" type="date" value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                style={{ width: '180px' }} />
              {filterDate && (
                <Button variant="secondary" size="sm" onClick={() => setFilterDate('')}>Clear</Button>
              )}
            </div>
          </div>

          {loading && <LoadingState text="Loading slots…" />}
          {error && <ErrorState text={error} onRetry={fetchSlots} />}

          {!loading && !error && slots.length === 0 && (
            <EmptyState icon="🗓" title="No slots found" text="No slots have been created yet. Use the form above to add the first slot." />
          )}

          {!loading && !error && slots.length > 0 && (
            <div className="table-wrapper">
              <table className="data-table" aria-label="Slot management table">
                <thead>
                  <tr>
                    <th scope="col">Date</th>
                    <th scope="col">Time</th>
                    <th scope="col">Capacity</th>
                    <th scope="col">Booked</th>
                    <th scope="col">Remaining</th>
                    <th scope="col">Status</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {slots.map((slot) => {
                    const remaining = slot.capacity - slot.booked_count;
                    return (
                      <tr key={slot.id}>
                        <td>{formatDate(slot.date)}</td>
                        <td style={{ fontWeight: 500 }}>{formatSlotTime(slot.start_time, slot.end_time)}</td>
                        <td>{slot.capacity}</td>
                        <td>{slot.booked_count}</td>
                        <td style={{ fontWeight: 600, color: remaining === 0 ? 'var(--color-error)' : remaining <= slot.capacity * 0.2 ? 'var(--color-warning)' : 'var(--color-success)' }}>
                          {remaining}
                        </td>
                        <td><Badge status={slot.status} /></td>
                        <td>
                          <SelectInput
                            id={`status-${slot.id}`}
                            value={slot.status}
                            onChange={(e) => handleStatusChange(slot.id, e.target.value)}
                            style={{ height: '32px', fontSize: 'var(--text-xs)', width: 'auto' }}
                            aria-label={`Change status of slot on ${formatDate(slot.date)}`}
                          >
                            <option value="available">Set Available</option>
                            <option value="almost_full">Set Almost Full</option>
                            <option value="full">Set Full</option>
                            <option value="closed">Set Closed</option>
                          </SelectInput>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
