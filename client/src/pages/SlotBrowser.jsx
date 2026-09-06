import React, { useState, useEffect } from 'react';
import { slotsApi } from '../api';
import SlotCard from '../components/ui/SlotCard';
import { LoadingState, EmptyState, ErrorState } from '../components/ui/States';
import { todayString } from '../utils/formatters';
import { Link } from 'react-router-dom';

export default function SlotBrowser() {
  const [date, setDate] = useState(todayString());
  const [slots, setSlots] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  async function fetchSlots(selectedDate) {
    setLoading(true);
    setError(null);
    try {
      const res = await slotsApi.list(selectedDate);
      setSlots(res.data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchSlots(date);
  }, [date]);

  return (
    <main className="page-main">
      <div className="container">
        {/* ── Page header ─── */}
        <div className="page-header-section">
          <h1 className="page-title">Slot Availability</h1>
          <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-2)' }}>
            Select a date to view available visit slots and their current capacity.
          </p>
        </div>

        {/* ── Date filter ─── */}
        <div style={{ display: 'flex', gap: 'var(--space-4)', alignItems: 'center', marginBottom: 'var(--space-6)', flexWrap: 'wrap' }}>
          <div className="form-field" style={{ flexDirection: 'row', alignItems: 'center', gap: 'var(--space-3)', margin: 0 }}>
            <label className="form-label" htmlFor="slot-date" style={{ whiteSpace: 'nowrap' }}>
              Select date
            </label>
            <input
              id="slot-date"
              type="date"
              className="form-input"
              style={{ width: '200px' }}
              value={date}
              min={todayString()}
              onChange={(e) => setDate(e.target.value)}
            />
          </div>

          <Link to="/register" className="btn btn--primary btn--sm" style={{ marginLeft: 'auto' }}>
            Book a visit
          </Link>
        </div>

        {/* ── Slot grid ─── */}
        {loading && <LoadingState text="Loading slots…" />}
        {error && <ErrorState text={error} onRetry={() => fetchSlots(date)} />}

        {!loading && !error && slots.length === 0 && (
          <EmptyState
            icon="🗓"
            title="No slots available"
            text="There are no open slots for the selected date. Try a different date or check back later."
          />
        )}

        {!loading && !error && slots.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 'var(--space-4)' }}>
            {slots.map((slot) => (
              <SlotCard key={slot.id} slot={slot} readOnly />
            ))}
          </div>
        )}

        {/* ── Legend ─── */}
        {!loading && slots.length > 0 && (
          <div style={{
            marginTop: 'var(--space-8)',
            padding: 'var(--space-4)',
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-md)',
            fontSize: 'var(--text-sm)',
            color: 'var(--color-text-muted)',
          }}>
            <strong style={{ display: 'block', marginBottom: 'var(--space-2)', color: 'var(--color-text)' }}>Status guide</strong>
            <div style={{ display: 'flex', gap: 'var(--space-6)', flexWrap: 'wrap' }}>
              <span><span style={{ color: 'var(--color-available)', fontWeight: 600 }}>Available</span> — seats remaining, open for booking</span>
              <span><span style={{ color: 'var(--color-almost-full)', fontWeight: 600 }}>Almost Full</span> — ≥80% capacity used</span>
              <span><span style={{ color: 'var(--color-full)', fontWeight: 600 }}>Full</span> — no seats remaining</span>
              <span><span style={{ color: 'var(--color-closed)', fontWeight: 600 }}>Closed</span> — not accepting bookings</span>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
