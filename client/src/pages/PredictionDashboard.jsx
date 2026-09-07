import React, { useCallback, useEffect, useState } from 'react';
import { predictionApi, slotsApi } from '../api';
import Alert from '../components/ui/Alert';
import Badge from '../components/ui/Badge';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/States';
import { formatDate, formatSlotTime, todayString } from '../utils/formatters';

function crowdStatus(level) {
  if (level === 'Full') return 'full';
  if (level === 'Almost Full') return 'almost_full';
  return 'available';
}

function percent(value) {
  return `${Number(value ?? 0).toFixed(1)}%`;
}

export default function PredictionDashboard() {
  const [date, setDate] = useState(todayString());
  const [slots, setSlots] = useState([]);
  const [predictions, setPredictions] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [predictionError, setPredictionError] = useState(null);

  const loadPredictions = useCallback(async (slotList) => {
    setPredictionError(null);
    if (!slotList.length) {
      setPredictions({});
      return;
    }

    const results = await Promise.all(
      slotList.map(async (slot) => {
        try {
          const response = await predictionApi.getSlotPrediction(slot.id);
          return [slot.id, { data: response.data, error: null }];
        } catch (err) {
          return [slot.id, { data: null, error: err.message }];
        }
      }),
    );

    const nextPredictions = Object.fromEntries(results);
    setPredictions(nextPredictions);

    const failed = results.filter(([, value]) => value.error);
    if (failed.length) {
      const firstError = failed[0][1].error;
      setPredictionError(
        failed.length === 1
          ? firstError
          : `Predictions could not be loaded for ${failed.length} slot(s). ${firstError}`,
      );
    }
  }, []);

  const fetchSlots = useCallback(async () => {
    setLoading(true);
    setError(null);
    setPredictionError(null);
    try {
      const response = await slotsApi.list(date);
      const slotList = response.data || [];
      setSlots(slotList);
      await loadPredictions(slotList);
    } catch (err) {
      setSlots([]);
      setPredictions({});
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [date, loadPredictions]);

  useEffect(() => {
    fetchSlots();
  }, [fetchSlots]);

  return (
    <main className="page-main">
      <div className="container">
        <div className="staff-notice" role="note">
          ⚠ Staff access only — AI Visitor Flow Prediction
          (Authentication will be added in Module 4)
        </div>

        <div className="page-header-section">
          <h1 className="page-title">AI Visitor Flow Prediction</h1>
          <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-2)' }}>
            Compare current bookings with the machine-learning estimate for each visit slot.
          </p>
        </div>

        <section className="card" style={{ marginBottom: 'var(--space-6)' }}>
          <div className="card__header">
            <h2 className="card__title">Prediction date</h2>
            <p className="muted">Predictions use the current booking count, visitor count, weekday and slot time.</p>
          </div>
          <div style={{ display: 'flex', gap: 'var(--space-4)', alignItems: 'end', flexWrap: 'wrap' }}>
            <div className="form-field">
              <label className="form-label" htmlFor="prediction-date">Select date</label>
              <input
                id="prediction-date"
                type="date"
                className="form-input"
                value={date}
                min={todayString()}
                onChange={(event) => setDate(event.target.value)}
              />
            </div>
            <button type="button" className="btn btn--secondary" onClick={fetchSlots} disabled={loading}>
              {loading ? 'Refreshing…' : 'Refresh predictions'}
            </button>
          </div>
        </section>

        {loading && <LoadingState text="Loading slots and predictions…" />}
        {error && <ErrorState text={error} onRetry={fetchSlots} />}
        {!loading && !error && predictionError && (
          <div style={{ marginBottom: 'var(--space-6)' }}>
            <Alert type="warning" title="Prediction service message">{predictionError}</Alert>
          </div>
        )}

        {!loading && !error && slots.length === 0 && (
          <EmptyState
            icon="📊"
            title="No slots found"
            text="There are no visit slots for the selected date. Create or choose another date."
          />
        )}

        {!loading && !error && slots.length > 0 && (
          <section aria-labelledby="prediction-slots-heading">
            <div style={{ marginBottom: 'var(--space-5)' }}>
              <h2 id="prediction-slots-heading" className="section-title">Slot predictions</h2>
              <p className="muted" style={{ marginTop: 'var(--space-1)' }}>{formatDate(date)}</p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 'var(--space-5)' }}>
              {slots.map((slot) => {
                const prediction = predictions[slot.id];

                return (
                  <article key={slot.id} className="card">
                    <div className="card__header" style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-4)', alignItems: 'flex-start' }}>
                      <div>
                        <h3 className="card__title">{formatSlotTime(slot.start_time, slot.end_time)}</h3>
                        <p className="muted">Slot #{slot.id}</p>
                      </div>
                      {prediction?.data && (
                        <Badge status={crowdStatus(prediction.data.crowd_level)} label={prediction.data.crowd_level} />
                      )}
                    </div>

                    {!prediction || (!prediction.data && !prediction.error) ? (
                      <LoadingState text="Calculating…" />
                    ) : prediction.error ? (
                      <Alert type="warning" title="Prediction unavailable">{prediction.error}</Alert>
                    ) : (
                      <div style={{ display: 'grid', gap: 'var(--space-5)' }}>
                        <div style={{ padding: 'var(--space-5)', background: 'var(--color-primary-faint)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)' }}>
                          <div className="muted">Predicted visitors</div>
                          <div style={{ fontSize: '2.25rem', fontWeight: 700, lineHeight: 1.1, marginTop: 'var(--space-1)', color: 'var(--color-primary)' }}>
                            {Number(prediction.data.predicted_visitors).toFixed(1)}
                          </div>
                          <div className="muted" style={{ marginTop: 'var(--space-1)' }}>
                            {percent(prediction.data.predicted_occupancy_percent)} predicted occupancy
                          </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 'var(--space-3)' }}>
                          <div style={{ padding: 'var(--space-4)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
                            <div className="muted">Capacity</div>
                            <strong style={{ fontSize: 'var(--text-xl)' }}>{prediction.data.capacity}</strong>
                          </div>
                          <div style={{ padding: 'var(--space-4)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
                            <div className="muted">Booked visitors</div>
                            <strong style={{ fontSize: 'var(--text-xl)' }}>{prediction.data.booked_visitors}</strong>
                          </div>
                          <div style={{ padding: 'var(--space-4)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
                            <div className="muted">Booked occupancy</div>
                            <strong style={{ fontSize: 'var(--text-xl)' }}>{percent(prediction.data.booked_occupancy_percent)}</strong>
                          </div>
                          <div style={{ padding: 'var(--space-4)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}>
                            <div className="muted">Bookings</div>
                            <strong style={{ fontSize: 'var(--text-xl)' }}>{prediction.data.booking_count}</strong>
                          </div>
                        </div>

                        <p className="muted">
                          AI estimate is a planning signal based on the trained model and current slot features.
                        </p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
