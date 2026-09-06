# Science Express — Visitor Management System

**B.Tech Final Year Project**  
Project IDs: **WD-02 & AIML-01** · SKIT Jaipur

A web-based visitor management system for the Science Express mobile science exhibition, with live entry/exit tracking and a planned AI visitor-flow prediction module.

---

## Module 1: Visitor Registration & Slot Management

Implemented: visitor registration, school group registration, slot creation, QR ticket generation, transactional capacity validation, booking lookup/cancel/reschedule, and Jest + Supertest coverage.

## Module 2: Entry/Exit Tracking & Live Crowd Monitoring

Implemented on `feature/module2-crowd-monitoring`:

- Staff/scanner/gate entry and exit events linked to a booking.
- Transactional event recording with booking row locking.
- Duplicate entry prevention and exit-before-entry prevention.
- Live crowd summary by date.
- Per-slot live occupancy and occupancy percentage.
- Visit event history for a booking.

### Module 2 API

| Method | Route | Description |
|---|---|---|
| POST | `/api/visit-events` | Record an entry or exit event |
| GET | `/api/visit-events/:ref` | Get visit event history for a booking |
| GET | `/api/visit-events/crowd?date=YYYY-MM-DD` | Get live crowd and per-slot occupancy |

Example entry:

```json
{
  "booking_ref": "SE-250825-A3F7",
  "event_type": "entry",
  "source": "scanner"
}
```

Example exit:

```json
{
  "booking_ref": "SE-250825-A3F7",
  "event_type": "exit",
  "source": "scanner"
}
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite, React Router, qrcode.react |
| Backend | Node.js, Express.js |
| Database | PostgreSQL (Neon cloud) |
| HTTP client | Axios |
| Testing | Jest, Supertest |

---

## Setup

```bash
cd server
npm install
npm run migrate
npm test
```

The migration applies `database/schema.sql`, including the Module 2 `visit_events` table.

Run the applications:

```bash
# Terminal 1
cd server
npm run dev

# Terminal 2
cd client
npm run dev
```

---

## Project Structure

```text
CrowdCast/
├── client/         React frontend
├── server/         Express backend
├── database/       schema.sql
└── Document.md
```

---

## Future Modules

| Module | Description | Planned integration |
|---|---|---|
| Module 3 | AI Visitor Flow Prediction | Booking + visit-event history → Python/Scikit-learn pipeline |
| Module 4 | Admin Dashboard, Auth, Alerts | Protected staff APIs, analytics, crowd thresholds |
