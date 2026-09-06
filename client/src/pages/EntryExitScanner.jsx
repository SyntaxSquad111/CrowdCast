import React, { useCallback, useEffect, useRef, useState } from 'react';
import { visitEventsApi, ticketsApi } from '../api';
import { ErrorState, LoadingState } from '../components/ui/States';
import Alert from '../components/ui/Alert';

const REFRESH_MS = 10000;
const VIDEO_WIDTH = 640;
const VIDEO_HEIGHT = 480;

function formatEventTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString([], {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

function occupancyLabel(percent) {
  if (percent >= 100) return 'Full';
  if (percent >= 80) return 'Almost full';
  return 'Available';
}

function extractConfirmationCode(rawValue) {
  try {
    const url = new URL(rawValue);
    const match = url.pathname.match(/\/ticket\/([^/]+)\/?$/i);
    if (match?.[1]) return decodeURIComponent(match[1]).toUpperCase();
  } catch {
    // QR may contain the confirmation code directly.
  }

  const value = rawValue.trim();
  return /^[A-Z0-9]{6,30}$/i.test(value) ? value.toUpperCase() : null;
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
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerSupported, setScannerSupported] = useState(false);
  const [scannerError, setScannerError] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [scannedCode, setScannedCode] = useState(null);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const detectorRef = useRef(null);
  const animationRef = useRef(null);
  const canvasRef = useRef(null);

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
    setScannerSupported(
      typeof window !== 'undefined' && 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia,
    );
  }, []);

  useEffect(() => {
    loadCrowd();
    const intervalId = window.setInterval(loadCrowd, REFRESH_MS);
    return () => window.clearInterval(intervalId);
  }, [loadCrowd]);

  const stopScanner = useCallback(() => {
    if (animationRef.current) {
      window.cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
    setScannerOpen(false);
  }, []);

  useEffect(() => () => stopScanner(), [stopScanner]);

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

  const hydrateTicketFromQr = useCallback(async (rawValue) => {
    const confirmationCode = extractConfirmationCode(rawValue);
    if (!confirmationCode) {
      setScannerError('The QR code is not a valid Science Express ticket.');
      return;
    }
    setScannedCode(confirmationCode);
    setScannerError(null);
    try {
      const response = await ticketsApi.get(confirmationCode);
      const ticket = response.data;
      const normalizedRef = ticket.booking_ref?.trim().toUpperCase();
      if (!normalizedRef) throw new Error('The scanned ticket does not contain a booking reference.');
      setBookingRef(normalizedRef);
      setMessage({ type: 'success', text: `Ticket verified for ${ticket.visitor_name || ticket.school_coordinator || 'visitor'} (${ticket.visitor_count} visitors).` });
      await loadHistory(normalizedRef);
    } catch (error) {
      setScannerError(error.message || 'Unable to verify the scanned ticket.');
    } finally {
      stopScanner();
    }
  }, [loadHistory, stopScanner]);

  const startScanner = async () => {
    setMessage(null);
    setScannerError(null);
    setScannedCode(null);
    if (!scannerSupported) {
      setScannerError('Camera QR scanning is not supported in this browser. Use the manual booking reference below.');
      return;
    }
    try {
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      detectorRef.current = detector;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: VIDEO_WIDTH }, height: { ideal: VIDEO_HEIGHT } },
        audio: false,
      });
      streamRef.current = stream;
      setScannerOpen(true);
      setScanning(true);
      requestAnimationFrame(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});
      });

      const scanFrame = async () => {
        if (!videoRef.current || videoRef.current.readyState < 2 || !detectorRef.current) {
          animationRef.current = window.requestAnimationFrame(scanFrame);
          return;
        }
        const canvas = canvasRef.current || document.createElement('canvas');
        canvasRef.current = canvas;
        const width = videoRef.current.videoWidth || VIDEO_WIDTH;
        const height = videoRef.current.videoHeight || VIDEO_HEIGHT;
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(videoRef.current, 0, 0, width, height);
        try {
          const codes = await detectorRef.current.detect(canvas);
          if (codes.length > 0 && codes[0].rawValue) {
            await hydrateTicketFromQr(codes[0].rawValue);
            return;
          }
        } catch {
          // Keep scanning; transient detection failures are normal between frames.
        }
        animationRef.current = window.requestAnimationFrame(scanFrame);
      };
      animationRef.current = window.requestAnimationFrame(scanFrame);
    } catch (error) {
      setScanning(false);
      setScannerOpen(false);
      setScannerError(error.name === 'NotAllowedError' ? 'Camera access was blocked. Allow camera permission and try again.' : error.message || 'Unable to start the camera.');
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const normalizedRef = bookingRef.trim().toUpperCase();
    if (!normalizedRef) {
      setMessage({ type: 'error', text: 'Enter or scan a booking reference first.' });
      return;
    }
    setSubmitting(true);
    setMessage(null);
    try {
      const response = await visitEventsApi.record({ booking_ref: normalizedRef, event_type: eventType, source });
      setMessage({ type: 'success', text: `${eventType === 'entry' ? 'Entry' : 'Exit'} recorded successfully for ${normalizedRef}.` });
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
          <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-2)' }}>Scan the Science Express ticket QR code, verify the booking, then record entry or exit.</p>
        </div>

        <Alert type="info" title="Staff / Gate mode">Camera scanning uses your browser&apos;s built-in QR detector. Keep the manual booking reference field as a fallback for unsupported browsers or camera-permission issues.</Alert>

        <section className="card" style={{ marginTop: 'var(--space-6)' }}>
          <div className="card__header"><h2 className="card__title">Scan visitor ticket</h2><p className="muted">Use the rear camera on a phone/tablet where available.</p></div>
          {scannerOpen ? (
            <div style={{ display: 'grid', gap: 'var(--space-3)', maxWidth: 680 }}>
              <div style={{ position: 'relative', background: '#111', borderRadius: 'var(--radius-lg)', overflow: 'hidden', aspectRatio: '4 / 3' }}>
                <video ref={videoRef} muted playsInline style={{ width: '100%', height: '100%', objectFit: 'cover' }} aria-label="QR scanner camera preview" />
                <div style={{ position: 'absolute', inset: '15%', border: '3px solid #fff', borderRadius: 'var(--radius-lg)', boxShadow: '0 0 0 9999px rgba(0,0,0,.28)' }} />
              </div>
              <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}><span className="muted">{scanning ? 'Point the camera at the ticket QR code.' : 'Scanner stopped.'}</span><button type="button" className="btn btn--secondary" onClick={stopScanner}>Stop camera</button></div>
            </div>
          ) : (
            <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}><button type="button" className="btn btn--primary btn--lg" onClick={startScanner}>Open camera scanner</button><span className="muted">{scannerSupported ? 'Camera QR detection is available in this browser.' : 'Camera QR detection is unavailable; use manual entry below.'}</span></div>
          )}
          {scannedCode && <p className="form-hint" style={{ marginTop: 'var(--space-3)' }}>Last scanned confirmation code: <strong>{scannedCode}</strong></p>}
          {scannerError && <div style={{ marginTop: 'var(--space-4)' }}><ErrorState text={scannerError} /></div>}
        </section>

        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(280px, 360px)', gap: 'var(--space-6)', marginTop: 'var(--space-6)' }}>
          <section className="card">
            <div className="card__header"><h2 className="card__title">Record visit event</h2><p className="muted">Scan first or enter the booking reference manually.</p></div>
            <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 'var(--space-5)' }}>
              <div className="form-field"><label className="form-label" htmlFor="booking-ref">Booking reference <span className="form-label__required">*</span></label><input id="booking-ref" className="form-input" value={bookingRef} onChange={(event) => setBookingRef(event.target.value)} placeholder="e.g. SE-260906-A123" autoCapitalize="characters" autoComplete="off" spellCheck="false" /><span className="form-hint">A successful QR scan fills this automatically.</span></div>
              <div className="form-field"><span className="form-label">Event type</span><div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-2)' }}><button type="button" className={`btn ${eventType === 'entry' ? 'btn--primary' : 'btn--secondary'}`} onClick={() => setEventType('entry')}>✓ Entry</button><button type="button" className={`btn ${eventType === 'exit' ? 'btn--primary' : 'btn--secondary'}`} onClick={() => setEventType('exit')}>↪ Exit</button></div></div>
              <div className="form-field"><label className="form-label" htmlFor="event-source">Source</label><select id="event-source" className="form-select" value={source} onChange={(event) => setSource(event.target.value)}><option value="scanner">Scanner</option><option value="staff">Staff</option><option value="gate">Gate</option></select></div>
              {message && <Alert type={message.type} title={message.type === 'success' ? 'Event recorded' : 'Verification / event message'}>{message.text}</Alert>}
              <button type="submit" className="btn btn--primary btn--lg" disabled={submitting}>{submitting ? 'Recording…' : `Record ${eventType === 'entry' ? 'Entry' : 'Exit'}`}</button>
            </form>
          </section>

          <section className="card"><div className="card__header"><h2 className="card__title">Live overview</h2><p className="muted">Refreshes every 10 seconds.</p></div>{crowdLoading ? <LoadingState text="Loading crowd…" /> : crowdError ? <ErrorState text={crowdError} /> : <div style={{ display: 'grid', gap: 'var(--space-4)' }}><div style={{ padding: 'var(--space-5)', background: 'var(--color-primary-faint)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)' }}><div className="muted">Current visitors inside</div><div style={{ fontSize: '2.25rem', fontWeight: 700, lineHeight: 1.1, marginTop: 'var(--space-1)' }}>{currentCrowd}</div></div><div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}><div style={{ padding: 'var(--space-4)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}><div className="muted">Active bookings</div><strong style={{ fontSize: 'var(--text-xl)' }}>{activeBookings}</strong></div><div style={{ padding: 'var(--space-4)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)' }}><div className="muted">Exited bookings</div><strong style={{ fontSize: 'var(--text-xl)' }}>{exitedBookings}</strong></div></div></div>}</section>
        </div>

        <section className="card" style={{ marginTop: 'var(--space-6)' }}><div className="card__header" style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-4)', alignItems: 'center', flexWrap: 'wrap' }}><div><h2 className="card__title">Booking event history</h2><p className="muted">Verify the latest state before admitting or releasing a group.</p></div><button type="button" className="btn btn--secondary" onClick={() => loadHistory(bookingRef)} disabled={historyLoading}>{historyLoading ? 'Checking…' : 'Check booking'}</button></div>{historyError && <ErrorState text={historyError} />}{!historyError && !history && <p className="muted">Scan a ticket or enter a booking reference and select “Check booking”.</p>}{history && <div><div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 'var(--space-4)', marginBottom: 'var(--space-5)' }}><div><div className="muted">Booking</div><strong>{history.booking_ref}</strong></div><div><div className="muted">Visitors</div><strong>{history.visitor_count}</strong></div><div><div className="muted">Slot</div><strong>{history.slot_date} · {history.slot_start_time}</strong></div></div>{history.events?.length ? <div style={{ overflowX: 'auto' }}><table className="data-table"><thead><tr><th>Event</th><th>Source</th><th>Visitors</th><th>Recorded</th></tr></thead><tbody>{history.events.map((item) => <tr key={item.id}><td style={{ textTransform: 'capitalize', fontWeight: 600 }}>{item.event_type}</td><td style={{ textTransform: 'capitalize' }}>{item.source}</td><td>{item.visitor_count}</td><td>{formatEventTime(item.scanned_at)}</td></tr>)}</tbody></table></div> : <p className="muted">No entry or exit events recorded yet.</p>}</div>}</section>

        <section style={{ marginTop: 'var(--space-10)' }}><div style={{ marginBottom: 'var(--space-5)' }}><h2 className="section-title">Live crowd by slot</h2><p className="muted" style={{ marginTop: 'var(--space-1)' }}>Use this view to spot slots approaching capacity.</p></div>{slotCrowd.length === 0 ? <div className="card"><p className="muted">No slots found for the selected day.</p></div> : <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 'var(--space-4)' }}>{slotCrowd.map((slot) => { const percent = Number(slot.occupancy_percent) || 0; return <article className="card" key={slot.slot_id}><div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-3)' }}><strong>{slot.start_time} – {slot.end_time}</strong><span className="muted">{occupancyLabel(percent)}</span></div><div style={{ fontSize: 'var(--text-2xl)', fontWeight: 700, marginTop: 'var(--space-3)' }}>{slot.live_count} / {slot.capacity}</div><div style={{ height: 8, background: 'var(--color-border)', borderRadius: 999, overflow: 'hidden', marginTop: 'var(--space-3)' }}><div style={{ width: `${Math.min(percent, 100)}%`, height: '100%', background: 'var(--color-primary)' }} /></div><div className="muted" style={{ marginTop: 'var(--space-2)' }}>{percent}% occupied</div></article>; })}</div>}</section>
      </div>
    </main>
  );
}
