import React from 'react';
import { Link } from 'react-router-dom';

export default function Home() {
  return (
    <main className="page-main">
      {/* ── Introduction ─────────────────────────────────────── */}
      <section className="home-intro">
        <div className="container">
          <p className="home-intro__eyebrow">Indian Railways · Ministry of Science &amp; Technology</p>
          <h1 className="home-intro__title">
            Welcome to Science Express — Book Your Visit
          </h1>
          <p className="home-intro__desc">
            Science Express is a unique mobile science exhibition travelling across India
            aboard a specially designed train. Reserve your visit slot in advance to explore
            interactive science exhibits, hands-on demonstrations, and educational displays
            for all age groups.
          </p>
          <div className="home-intro__actions">
            <Link to="/register" className="btn btn--primary btn--lg">
              Book an Individual Visit
            </Link>
            <Link to="/school-register" className="btn btn--secondary btn--lg">
              School Group Booking
            </Link>
          </div>
        </div>
      </section>

      {/* ── Quick info ────────────────────────────────────────── */}
      <section aria-label="Exhibition information">
        <div className="container">
          <div className="home-info">
            <div className="info-card">
              <p className="info-card__label">Exhibition Type</p>
              <p className="info-card__value">Free Entry</p>
              <p className="info-card__sub">No ticket charges. Slot booking is mandatory.</p>
            </div>
            <div className="info-card">
              <p className="info-card__label">Visitor Types</p>
              <p className="info-card__value">All Ages</p>
              <p className="info-card__sub">Individuals, families, and school groups welcome.</p>
            </div>
            <div className="info-card">
              <p className="info-card__label">Group Bookings</p>
              <p className="info-card__value">Schools</p>
              <p className="info-card__sub">Dedicated group booking flow for educational institutions.</p>
            </div>
            <div className="info-card">
              <p className="info-card__label">Digital Ticket</p>
              <p className="info-card__value">QR Code</p>
              <p className="info-card__sub">Receive a digital ticket with QR code after booking.</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Booking options ────────────────────────────────────── */}
      <section className="home-booking" aria-labelledby="booking-heading">
        <div className="container">
          <h2 className="home-booking__heading" id="booking-heading">How to Book</h2>
          <div className="booking-option-grid">
            <Link to="/register" className="booking-option">
              <span className="booking-option__tag">Individual / Family</span>
              <h3 className="booking-option__title">Visit as an Individual</h3>
              <p className="booking-option__desc">
                Register your name, contact details, and preferred date and time.
                Choose an available slot and receive a confirmed digital ticket with a QR code.
                Suitable for individuals and families of up to 50 visitors.
              </p>
              <span className="booking-option__cta">Register now →</span>
            </Link>

            <Link to="/school-register" className="booking-option">
              <span className="booking-option__tag">School / Institution</span>
              <h3 className="booking-option__title">School Group Visit</h3>
              <p className="booking-option__desc">
                Book a group visit for your school with a dedicated group registration form.
                Provide student count, accompanying staff count, and preferred slot.
                Receive a group booking confirmation with a QR code for entry.
              </p>
              <span className="booking-option__cta">Register school group →</span>
            </Link>

            <Link to="/my-booking" className="booking-option">
              <span className="booking-option__tag">Manage</span>
              <h3 className="booking-option__title">Find Your Booking</h3>
              <p className="booking-option__desc">
                Already registered? Look up your booking using the booking reference you received.
                View your ticket, check status, or cancel/reschedule your visit from this page.
              </p>
              <span className="booking-option__cta">Look up booking →</span>
            </Link>
          </div>
        </div>
      </section>

      {/* ── Slot availability ─────────────────────────────────── */}
      <section style={{ paddingBottom: 'var(--space-12)', borderTop: '1px solid var(--color-border)' }}>
        <div className="container" style={{ paddingTop: 'var(--space-10)' }}>
          <h2 className="home-booking__heading">Check Available Slots</h2>
          <p style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-5)', fontSize: 'var(--text-base)' }}>
            View slot availability before booking. Slots showing &ldquo;Almost Full&rdquo; have limited
            seats remaining — book soon.
          </p>
          <Link to="/slots" className="btn btn--secondary">
            View slot availability
          </Link>
        </div>
      </section>
    </main>
  );
}
