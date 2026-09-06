import React, { useCallback, useEffect, useState } from 'react';
import { visitEventsApi } from '../api';
import { ErrorState, LoadingState } from '../components/ui/States';
import Alert from '../components/ui/Alert';

const REFRESH_MS = 10000;

function formatEventTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString([], {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function occupancyLabel(percent) {
  if (percent >= 100) return 'Full';
  if (percent >= 80) return 'Almost full';
  return 'Available';
}

export default function EntryExitScanner() {
  const [bookingRef, setBookingRef] = useState('');
  const [eventType, setEventType] = useState('entry');
  const [source, setSource] = useState('scanner');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState(null);
  const [crowd, setCrowd] = useState(null);
  const [crowdLoading, setCrowdLoading] = useState(true);
  const [crowdError, setCrowdError] = useState(null);
  const [history, setHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState(null);

  const loadCrowd = useCallback(async () => {
    try {
      setCrowdError(null);
      const response = await visitEventsApi.getLiveCrowd();
      setCrowd(response.data);
    } catch (error) {
      setCrowdError(error.message);
    } finally {
      setCrowdLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCrowd();
    const intervalId = window.setInterval(loadCrowd, REFRESH_MS);
    return () => window.clearInterval(intervalId);
  }, [loadCrowd]);

  const loadHistory = async (ref) => {
    const normalizedRef = ref.trim().toUpperCase();
    if (!normalizedRef) return;

    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const response = await visitEventsApi.getBookingEvents(normalizedRef);
      setHistory(response.data);
    } catch (error) {
      setHistory(null);
      setHistoryError(error.message);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const normalizedRef = bookingRef.trim().toUpperCase();
    if (!normalizedRef) {
      setMessage({ type: 'error', text: 'Enter a booking reference first.' });
      return;
    }

    setSubmitting(true);
    setMessage(null);
    try {
      const response = await visitEventsApi.record({
        booking_ref: normalizedRef,
        event_type: eventType,
        source,
      });

      setMessage({
        type: 'success',
        text: `${eventType === 'entry' ? 'Entry' : 'Exit'} recorded successfully for ${normalizedRef}.`,
      });
      setHistory(response.data);
      await loadCrowd();
    } catch (error) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setSubmitting(false);
    }
  };

  const currentCrowd = crowd?.current_crowd ?? 0;
  const activeBookings = crowd?.active_bookings ?? 0;
  const exitedBookings = crowd?.exited_bookings ?? 0;
  const slotCrowd = crowd?.slots ?? [];

  return (
    <main className="page-main">
      <div className="container">
        <div className="page-header-section">
          <h1 className="page-title">Gate Scanner & Live Crowd</h1>
          <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-2)' }}>
            Staff-facing entry and exit verification using the booking reference on the visitor ticket.
          </p>
        </div>

        <Alert type="info" title="Staff / Demo mode">
          QR scanning hardware is not connected yet. Enter the booking reference printed on the ticket to record entry or exit.
        </Alert>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(280px, 360px)', gap: 'var(--space-6)', marginTop: 'var(--space-6)' }}>
          <section className="card">
            <div className="card__header">
              <h2 className="card__title">Record visit event</h2>
              <p className="muted">Use one event per visit stage.</p>
            </div>

            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 'var(--space-5)' }}>
              <div className="form-field">
                <label className="form-label" htmlFor="booking-ref">Booking reference <span className="form-label__required">*</span></label>
                <input
                  id="booking-ref"
                  className="form-input"
                  value={bookingRef}
                  onChange={(event) => setBookingRef(event.target.value)}
                  placeholder="e.g. BK-XXXXXX"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck="false"
                />
                <span className="form-hint">Read the booking reference from the ticket below the QR code.</span>
              </div>

              <div className="form-field">
                <span className="form-label">Event type</span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}>
                  <button type="button" className={`btn ${eventType === 'entry' ? 'btn--primary' : 'btn--secondary'}`} onClick={() => setEventType('entry')}>
                    ✓ Entry
                  </button>
                  <button type="button" className={`btn ${eventType === 'exit' ? 'btn--primary' : 'btn--secondary'}`} onClick={() => setEventType('exit')}>
                    ↪ Exit
                  </button>
                </div>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="event-source">Source</label>
                <select id="event-source" className="form-select" value={source} onChange={(event) => setSource(event.target.value)}>
                  <option value="scanner">Scanner</option>
                  <option value="staff">Staff</option>
                  <option value="gate">Gate</option>
                </select>
              </div>

              {message && <Alert type={message.type} title={message.type === 'success' ? 'Event recorded' : 'Unable to record event'}>{message.text}</Alert>}

              <button type="submit" className="btn btn--primary btn--lg" disabled={submitting}>
                {submitting ? 'Recording…' : `Record ${eventType === 'entry' ? 'Entry' : 'Exit'}`}
              </button>
            </form>
          </section>

          <section className="card">
            <div className="card__header">
              <h2 className="card__title">Live overview</h2>
              <p className="muted">Refreshes every 10 seconds.</p>
            </div>

            {crowdLoading ? (
              <LoadingState text="Loading crowd…" />
            ) : crowdError ? (
              <ErrorState text={crowdError} />
            ) : (
              <div style={{ display: 'grid', gap: 'var(--space-4)' }}>
                <div style={{ padding: 'var(--space-5)', background: 'var(--color-primary-faint)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)' }}>
                  <div className="muted">Current visitors inside</div>
                  <div style={{ fontSize: '2.25rem', fontWeight: 700, lineHeight: 1.1, marginTop: 'var(--space-1)' }}>{currentCrowd}</div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
                  <div style={{ padding: 'var(--space-4)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
                    <div className="muted">Active bookings</div>
                    <strong style={{ fontSize: 'var(--text-xl)' }}>{activeBookings}</strong>
                  </div>
                  <div style={{ padding: 'var(--space-4)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
                    <div className="muted">Exited bookings</div>
                    <strong style={{ fontSize: 'var(--text-xl)' }}>{exitedBookings}</strong>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        <section className="card" style={{ marginTop: 'var(--space-6)' }}>
          <div className="card__header" style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-4)', alignItems: 'center', flexWrap: 'wrap' }}>
            <div>
              <h2 className="card__title">Booking event history</h2>
              <p className="muted">Verify the latest state before admitting or releasing a group.</p>
            </div>
            <button type="button" className="btn btn--secondary" onClick={() => loadHistory(bookingRef)} disabled={historyLoading}>
              {historyLoading ? 'Checking…' : 'Check booking'}
            </button>
          </div>

          {historyError && <ErrorState text={historyError} />}
          {!historyError && !history && <p className="muted">Enter a booking reference and select “Check booking”.</p>}
          {history && (
            <div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 'var(--space-4)', marginBottom: 'var(--space-5)' }}>
                <div><div className="muted">Booking</div><strong>{history.booking_ref}</strong></div>
                <div><div className="muted">Visitors</div><strong>{history.visitor_count}</strong></div>
                <div><div className="muted">Slot</div><strong>{history.slot_date} · {history.slot_start_time}</strong></div>
              </div>
              {history.events?.length ? (
                <div style={{ overflowX: 'auto' }}>
                  <table className="data-table">
                    <thead><tr><th>Event</th><th>Source</th><th>Visitors</th><th>Recorded</th></tr></thead>
                    <tbody>
                      {history.events.map((item) => (
                        <tr key={item.id}>
                          <td style={{ textTransform: 'capitalize', fontWeight: 600 }}>{item.event_type}</td>
                          <td style={{ textTransform: 'capitalize' }}>{item.source}</td>
                          <td>{item.visitor_count}</td>
                          <td>{formatEventTime(item.scanned_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="muted">No entry or exit events recorded yet.</p>
              )}
            </div>
          )}
        </section>

        <section style={{ marginTop: 'var(--space-10)' }}>
          <div style={{ marginBottom: 'var(--space-5)' }}>
            <h2 className="section-title">Live crowd by slot</h2>
            <p className="muted" style={{ marginTop: 'var(--space-1)' }}>Use this view to spot slots approaching capacity.</p>
          </div>

          {slotCrowd.length === 0 ? (
            <div className="card"><p className="muted">No slots found for the selected day.</p></div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 'var(--space-4)' }}>
              {slotCrowd.map((slot) => {
                const percent = Number(slot.occupancy_percent) || 0;
                return (
                  <article className="card" key={slot.slot_id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-3)' }}>
                      <strong>{slot.start_time} – {slot.end_time}</strong>
                      <span className="muted">{occupancyLabel(percent)}</span>
                    </div>
                    <div style={{ fontSize: 'var(--text-2xl)', fontWeight: 700, marginTop: 'var(--space-3)' }}>
                      {slot.live_count} / {slot.capacity}
                    </div>
                    <div style={{ height: 8, background: 'var(--color-border)', borderRadius: 999, overflow: 'hidden', marginTop: 'var(--space-3)' }}>
                      <div style={{ width: `${Math.min(percent, 100)}%`, height: '100%', background: 'var(--color-primary)' }} />
                    </div>
                    <div className="muted" style={{ marginTop: 'var(--space-2)' }}>{percent}% occupied</div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
