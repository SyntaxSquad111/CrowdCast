import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { ticketsApi } from '../api';
import { LoadingState, ErrorState } from '../components/ui/States';
import Alert from '../components/ui/Alert';
import Badge from '../components/ui/Badge';
import Button from '../components/ui/Button';
import { formatDate, formatSlotTime, bookingTypeLabel } from '../utils/formatters';

export default function TicketView() {
  const { confirmationCode } = useParams();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // QR code encodes the public ticket URL so Entry Verification can scan it
  const ticketUrl = `${window.location.origin}/ticket/${confirmationCode}`;

  useEffect(() => {
    ticketsApi.get(confirmationCode)
      .then((res) => setTicket(res.data))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [confirmationCode]);

  if (loading) return (
    <main className="page-main"><div className="container"><LoadingState text="Loading your ticket…" /></div></main>
  );

  if (error) return (
    <main className="page-main">
      <div className="container">
        <ErrorState text={error} />
        <div style={{ textAlign: 'center', marginTop: 'var(--space-4)' }}>
          <Link to="/my-booking" className="btn btn--secondary">Find My Booking</Link>
        </div>
      </div>
    </main>
  );

  const isCancelled = ticket.status === 'cancelled';

  return (
    <main className="page-main">
      <div className="container">
        <div className="page-header-section">
          <h1 className="page-title">
            {isCancelled ? 'Booking Cancelled' : 'Your Visit Ticket'}
          </h1>
          {!isCancelled && (
            <p style={{ color: 'var(--color-text-muted)', marginTop: 'var(--space-2)' }}>
              Please show this ticket at the Science Express entry gate.
            </p>
          )}
        </div>

        {isCancelled && (
          <Alert type="warning" title="This booking is cancelled">
            This booking was cancelled and is no longer valid for entry.
            You may make a new booking if you wish to visit.
          </Alert>
        )}

        {!isCancelled && (
          <>
            <Alert type="success" title="Booking Confirmed">
              Your visit has been successfully booked. Bring this ticket (printed or on your phone) to the exhibition.
            </Alert>

            <div style={{ marginTop: 'var(--space-6)' }}>
              {/* ── Ticket ─── */}
              <div className="ticket">
                {/* Header */}
                <div className="ticket__header">
                  <p className="ticket__header-label">Science Exhibition</p>
                  <p className="ticket__exhibition-name">Science Express</p>
                </div>

                {/* Body */}
                <div className="ticket__body">
                  <div className="ticket__details">
                    <div className="ticket__detail-item">
                      <span className="ticket__detail-label">Name / Group</span>
                      <span className="ticket__detail-value">
                        {ticket.visitor_name || ticket.school_coordinator}
                        {ticket.school_name && (
                          <span style={{ display: 'block', fontWeight: 400, fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)' }}>
                            {ticket.school_name}
                          </span>
                        )}
                      </span>
                    </div>

                    <div className="ticket__detail-item">
                      <span className="ticket__detail-label">Visit Date</span>
                      <span className="ticket__detail-value">{formatDate(ticket.slot_date)}</span>
                    </div>

                    <div className="ticket__detail-item">
                      <span className="ticket__detail-label">Time Slot</span>
                      <span className="ticket__detail-value">{formatSlotTime(ticket.slot_start_time, ticket.slot_end_time)}</span>
                    </div>

                    <div className="ticket__detail-item">
                      <span className="ticket__detail-label">Visitors</span>
                      <span className="ticket__detail-value">
                        {ticket.visitor_count} {ticket.visitor_count === 1 ? 'person' : 'persons'}
                      </span>
                    </div>

                    <div className="ticket__detail-item">
                      <span className="ticket__detail-label">Type</span>
                      <span className="ticket__detail-value">
                        <Badge status={ticket.booking_type} label={bookingTypeLabel(ticket.booking_type)} />
                      </span>
                    </div>

                    <div className="ticket__detail-item">
                      <span className="ticket__detail-label">Status</span>
                      <span className="ticket__detail-value">
                        <Badge status={ticket.status} label={ticket.status.charAt(0).toUpperCase() + ticket.status.slice(1)} />
                      </span>
                    </div>
                  </div>

                  {/* QR Code */}
                  <div className="ticket__qr">
                    <QRCodeSVG
                      value={ticketUrl}
                      size={120}
                      level="M"
                      marginSize={1}
                      aria-label={`QR code for ticket ${ticket.confirmation_code}`}
                    />
                    <p className="ticket__qr-label">Scan at entry</p>
                  </div>
                </div>

                {/* Footer */}
                <div className="ticket__footer">
                  <div>
                    <p className="ticket__ref">Booking Reference</p>
                    <p className="ticket__ref-value">{ticket.booking_ref}</p>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <p className="ticket__ref">Confirmation Code</p>
                    <p className="ticket__ref-value">{ticket.confirmation_code}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* ── Actions below ticket ─── */}
            <div style={{ display: 'flex', gap: 'var(--space-3)', marginTop: 'var(--space-6)', flexWrap: 'wrap' }}>
              <Button variant="primary" onClick={() => window.print()}>
                Print Ticket
              </Button>
              <Link to="/my-booking" className="btn btn--secondary">
                Manage Booking
              </Link>
              <Link to="/" className="btn btn--secondary">
                Return Home
              </Link>
            </div>

            <p style={{ marginTop: 'var(--space-6)', fontSize: 'var(--text-sm)', color: 'var(--color-text-muted)' }}>
              <strong>Note:</strong> Please arrive 10 minutes before your slot time.
              Entry will be verified using this ticket&apos;s QR code or booking reference at the gate.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
