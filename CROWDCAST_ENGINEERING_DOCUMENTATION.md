# CrowdCast — Science Express Visitor Management System
## Engineering, Product & Operational Documentation

**Documentation baseline:** v1.0  
**Documentation date:** 10 October 2026  
**Repository:** `mayank-kumar111/CrowdCast`  
**Branch covered:** `main`  
**Current implementation head reviewed:** `a83945683a0741cf3883a5bd65a738b32cec6cff`

> This document is the engineering source of truth for the current CrowdCast implementation. It is intentionally written as an engineering/product readiness document rather than a marketing README. It records the architecture, business flows, implementation decisions, security model, database model, machine-learning pipeline, notification architecture, testing evidence, operating model, known limitations, and remaining work.

---

## 1. Executive Summary

CrowdCast is a full-stack visitor management and crowd-intelligence platform designed for a Science Express / science exhibition visitor experience.

The system manages the complete lifecycle of a scheduled visit:

`visitor registration → time-slot reservation → capacity enforcement → QR ticket → entry scan → live crowd state → exit scan → analytics → visitor-flow prediction → notification delivery`

The platform supports two booking types:

- Individual visitors
- School groups

The current application combines:

- React-based public and staff/admin interfaces
- Express REST APIs
- PostgreSQL / Neon as the operational system of record
- Clerk authentication and organization-based RBAC
- Arcjet request protection
- QR generation and camera scanning
- Python / FastAPI machine-learning prediction
- Historical reports and CSV exports
- Resend email delivery through an asynchronous notification outbox and worker

The implementation is modular. Modules 1–6 have been merged to `main`. Production hardening is currently being implemented on `feature/production-hardening`.

### Current verified implementation status

The latest full backend test run on `feature/notification-requeue` passed:

- **11 test suites**
- **65 tests**
- **0 failed tests**

The real notification flow has also been verified against PostgreSQL and Resend. A booking-created notification was persisted as `queued`, processed by the notification worker, successfully accepted by Resend, and persisted as `sent` with a provider message ID.

These are local implementation verification results. They are **not production SLA or deliverability guarantees**.

Additional current verification evidence:

- FastAPI `/health` returned `status: ok` with `model_loaded: true`.
- FastAPI `/predict` returned successful `200 OK` responses.
- Express successfully consumed the ML prediction service; the prediction route returned normal `304` responses after successful prediction generation.
- The React prediction dashboard was visually verified with the prediction card rendering correctly.
- The frontend production build completed successfully with 414 modules transformed.
- The build emitted a non-blocking warning that the main JavaScript chunk is larger than 500 kB after minification.

---

# 2. Product Definition

## 2.1 Problem Statement

A science exhibition, mobile museum, or scheduled visitor attraction needs to answer several operational questions reliably:

1. How many people can be accepted in each time slot?
2. Can concurrent users accidentally overbook a slot?
3. Can a visitor retrieve a valid ticket after booking?
4. Can staff quickly validate entry and exit?
5. What is the current crowd inside the venue?
6. What visitor volume should staff expect for upcoming slots?
7. Which dates and time slots perform best?
8. Did a booking confirmation/cancellation/reschedule notification actually enter the delivery pipeline?
9. Can administrators separate operational staff actions from configuration and reporting actions?

CrowdCast addresses these requirements through transaction-safe bookings, event-based occupancy tracking, prediction, role separation, analytics, and asynchronous communication.

## 2.2 Product Objectives

### Primary objectives

- Provide individual and school-group booking flows.
- Enforce slot-level capacity safely under concurrent requests.
- Generate booking references and confirmation codes.
- Provide QR-based visitor tickets.
- Support booking lookup, cancellation, and rescheduling.
- Track entry/exit transitions.
- Provide live crowd occupancy.
- Predict visitor demand for future slots.
- Provide staff and administrator dashboards.
- Produce historical analytics and CSV exports.
- Communicate booking lifecycle events through email.
- Keep external email failures from rolling back booking transactions.

### Secondary engineering objectives

- Keep business logic out of route handlers.
- Use PostgreSQL as the source of truth.
- Use database constraints as a second line of defense.
- Keep external providers behind dedicated integration boundaries.
- Provide automated regression tests for major modules.
- Make failure states explicit rather than silently swallowing errors.

---

# 3. Current Scope and Status

| Area | Status | Current implementation |
|---|---|---|
| Individual visitor registration | Implemented | Module 1 |
| School-group registration | Implemented | Module 1 |
| Time-slot creation | Implemented | Admin-only |
| Capacity validation | Implemented | Transaction + row locking |
| Booking lookup | Implemented | Booking reference |
| Booking cancellation | Implemented | Capacity restored |
| Booking reschedule | Implemented | New slot validation |
| QR ticket generation | Implemented | React QR component |
| QR ticket scanning | Implemented | ZXing browser |
| Manual staff scanning | Implemented | Booking reference flow |
| Entry/exit tracking | Implemented | Module 2 |
| Live crowd monitoring | Implemented | Staff dashboard |
| Visitor-flow prediction | Implemented | Module 3 |
| Clerk authentication | Implemented | Module 4 |
| Organization RBAC | Implemented | Staff/Admin |
| Arcjet protection | Implemented | Module 4 |
| Staff dashboard | Implemented | Module 4 |
| Admin analytics | Implemented | Module 5 |
| CSV export | Implemented | Module 5 |
| Notification outbox | Implemented | Module 6 |
| Resend email delivery | Implemented | Module 6 |
| Notification retries | Implemented | Module 6 |
| Notification API | Implemented | Admin API |
| Notification requeue action | Implemented on hardening branch | Admin-only failed-notification requeue endpoint and Notification Center action |
| Admin notification UI | Implemented | `/admin/notifications` admin-only monitoring page |
| Render deployment blueprint | Implemented on hardening branch | API + ML web services, dedicated notification worker, static frontend, health checks, version pinning, and environment wiring |
| Production email domain | **Not completed** | Requires verified domain/sender |
| Versioned database migrations | Implemented | Numbered SQL migrations + `schema_migrations` tracking |
| Production-grade ML evaluation | **Not ready** | Dataset is currently too small |

---

# 4. Module History and Engineering Milestones

## Module 1 — Booking & Visitor Management

Core capabilities:

- Slot creation
- Individual registration
- School registration
- Capacity checks
- Booking references
- Confirmation codes
- Booking lookup
- Cancellation
- Rescheduling
- Transaction-safe capacity handling
- QR ticket generation

Historical local verification reached the initial Module 1 regression suite successfully.

## Module 2 — Entry/Exit & Live Crowd Monitoring

Introduced:

- `visit_events`
- Entry/exit state transitions
- Duplicate-event protection
- Live crowd calculations
- Staff scanner UI
- Camera QR scanner

Database-level partial unique indexes prevent more than one entry and one exit event for a booking.

The real QR scanner uses `@zxing/browser`.

## Module 3 — AI Visitor-Flow Prediction

Introduced:

- Historical dataset construction
- Observed-entry targets
- Booking fallback targets
- Random Forest regression
- Model metadata
- FastAPI prediction endpoint
- Express → ML API integration
- Staff prediction dashboard

Important limitation:

The currently verified training dataset contained only a small number of historical observations. Evaluation is intentionally skipped until the observed dataset reaches the configured minimum evaluation size.

Therefore, the model output should currently be treated as **experimental operational assistance**, not statistically validated forecasting.

## Module 4 — Authentication, RBAC & API Security

Introduced:

- Clerk frontend authentication
- Clerk backend middleware
- Organization-based authorization
- Staff/admin access separation
- Arcjet request protection
- Protected dashboards and management pages

Role mapping:

| Clerk role | CrowdCast access |
|---|---|
| `org:member` | Staff |
| `org:admin` | Admin + Staff |

### Local Arcjet development behavior

Arcjet remains part of the request-security architecture. For local environments where the Arcjet decision service is not reachable, the server supports `ARCJET_ENABLED=false` so development traffic can proceed without the network-dependent Arcjet call. This switch is a local-development accommodation; it does not imply that Arcjet protection is disabled in production.

## Module 5 — Reports & Analytics

Introduced:

- Date-range analytics
- Daily booking/visitor trends
- Peak-day analysis
- Peak-hour analysis
- Utilization metrics
- Attendance rate
- Average visitors per booking
- Slot analytics
- CSV exports

The analytics endpoint is admin-only.

## Module 6 — Notifications & Visitor Communication

Merged to `main` in PR #8.

The current hardening branch is:

`feature/production-hardening`

Introduced:

- Notification outbox table
- Booking confirmation events
- Booking cancellation events
- Booking reschedule events
- Admin notification API
- Resend email integration
- Notification worker
- Retry handling
- Provider message IDs
- Idempotency keys
- Delivery tests
- Admin Notification Center UI
- Status filtering and refresh behavior
- Delivery-log visibility for attempts, provider IDs, and failures

Real end-to-end verification:

`queued → worker → Resend → sent`

---

# 5. System Architecture

## 5.1 High-Level Architecture

```
                         ┌─────────────────────────────┐
                         │         Visitor / Staff     │
                         │      Browser / Mobile Web   │
                         └──────────────┬──────────────┘
                                        │
                               React + Axios
                                        │
                              Clerk Bearer Token
                                        │
                                        v
                    ┌─────────────────────────────────────┐
                    │          Express 5 API              │
                    │                                     │
                    │  Helmet → CORS → Clerk → Arcjet    │
                    │              → RBAC                 │
                    └───────┬────────┬────────┬───────────┘
                            │        │        │
                            │        │        └──────────────┐
                            │        │                       │
                            v        v                       v
                     PostgreSQL    ML API              Notification
                       / Neon     FastAPI                 Worker
                            │        │                       │
                            │        │                    Resend
                            │        │
                            └────────┴──── source of truth /
                               prediction integrations
```

## 5.2 Architectural Principles

### API-first separation

The React application is responsible for presentation and interaction. Business operations are implemented in the backend.

### Service-layer architecture

Route files define endpoints and validation. Controllers translate HTTP requests into application operations. Services own business logic and database interactions.

### PostgreSQL as the source of truth

Bookings, capacity, visit events, analytics state, and notification state are persisted in PostgreSQL.

### Transactional booking operations

Booking creation, cancellation, and rescheduling use transactions and row-level locking where capacity can be contested.

### External-provider isolation

The ML system is isolated behind a FastAPI service.

Email delivery is isolated through a notification outbox and worker instead of being performed directly inside the booking request.

### Defense in depth

Authentication and authorization exist at the backend even though protected frontend routes also exist.

---

# 6. Request Security Path

For protected API requests:

```
React
  ↓
Axios interceptor
  ↓
Authorization: Bearer <Clerk token>
  ↓
clerkMiddleware()
  ↓
Arcjet request protection
  ↓
route-level RBAC
  ↓
controller
  ↓
service
  ↓
PostgreSQL / external provider
```

Important rule:

**Frontend route protection is not considered sufficient authorization.**

The backend independently verifies authentication and organization role.

---

# 7. Repository Structure

Current architecture:

```
CrowdCast/
├── client/
│   └── src/
│       ├── api/
│       ├── components/
│       │   ├── auth/
│       │   └── layout/
│       ├── pages/
│       ├── styles/
│       ├── App.jsx
│       └── main.jsx
│
├── server/
│   ├── src/
│   │   ├── controllers/
│   │   ├── db/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   └── workers/
│   ├── tests/
│   ├── server.js
│   ├── package.json
│   └── .env.example
│
├── database/
│   └── schema.sql
│
└── ml/
    ├── api.py
    ├── requirements.txt
    ├── scripts/
    │   ├── build_dataset.py
    │   ├── train_model.py
    │   └── predict.py
    ├── data/
    └── models/
```

## 7.1 Backend responsibility boundaries

| Layer | Responsibility |
|---|---|
| Routes | HTTP paths, validation, access middleware |
| Controllers | Request/response orchestration |
| Services | Business logic and integration logic |
| Middleware | Auth, rate limiting, error handling |
| Database | Persistent operational state |
| Workers | Periodic/background processing |

---

# 8. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19 |
| Build | Vite 8 |
| Routing | React Router 7 |
| HTTP client | Axios |
| QR generation | qrcode.react |
| QR scanning | @zxing/browser |
| Frontend auth | @clerk/react |
| Backend | Node.js + Express 5 |
| Validation | express-validator |
| Database driver | pg |
| Database | PostgreSQL / Neon |
| Security headers | Helmet |
| CORS | cors |
| Rate limiting/security | Arcjet |
| Authentication backend | @clerk/express |
| Email | Resend |
| Backend testing | Jest + Supertest |
| ML API | FastAPI |
| ML framework | scikit-learn |
| Data processing | pandas |
| Model persistence | joblib |

Current repository package versions are recorded in:

- `client/package.json`
- `server/package.json`
- `ml/requirements.txt`

---

# 9. Product Roles

## 9.1 Public Visitor

A public visitor can:

- Browse slots
- Register individually
- Register a school group
- Look up bookings
- View tickets
- Cancel bookings
- Reschedule bookings

## 9.2 Staff

Staff can:

- Sign in using Clerk
- View the staff dashboard
- Scan tickets
- Manually process booking references
- Record entry/exit
- Monitor live crowd
- View visitor-flow predictions

## 9.3 Admin

Administrators can perform all staff actions plus:

- Create slots
- Change slot status
- View analytics
- Export analytics CSVs
- Inspect notification delivery state through the admin API
- Manage organization membership and operational configuration through the identity/provider systems

---

# 10. Core Business Workflows

## 10.1 Individual Booking

```
Visitor selects slot
      ↓
Visitor enters details
      ↓
Validation
      ↓
Transaction begins
      ↓
Slot row locked
      ↓
Capacity verified
      ↓
Visitor created/reused
      ↓
Booking created
      ↓
Slot booked_count updated
      ↓
Notification outbox row queued
      ↓
Transaction committed
      ↓
Ticket returned
```

The important architectural property is that the notification queue is created as part of the booking transaction. A booking should not commit while its corresponding queue operation fails.

## 10.2 School Group Booking

```
School details
    ↓
Student + staff counts
    ↓
Capacity validation
    ↓
school_groups record
    ↓
booking record
    ↓
confirmation notification
    ↓
ticket / booking response
```

The school group's total visitor count is:

`student_count + staff_count`

## 10.3 Cancellation

```
Booking reference
     ↓
Lock/update booking
     ↓
Validate current state
     ↓
Restore slot capacity
     ↓
Set cancelled status
     ↓
Queue cancellation notification
     ↓
Commit
```

## 10.4 Rescheduling

```
Booking reference + new slot
        ↓
Validate old booking
        ↓
Validate destination slot
        ↓
Capacity transaction
        ↓
Move booking
        ↓
Update slot counters
        ↓
Queue reschedule notification
        ↓
Commit
```

## 10.5 Entry / Exit

```
QR scan / manual reference
          ↓
booking lookup
          ↓
state validation
          ↓
visit_events insert
          ↓
live crowd derived from event state
```

Entry and exit are modeled as immutable event records rather than overwriting a single booking field.

## 10.6 Notification Delivery

```
Booking lifecycle event
        ↓
notifications.status = queued
        ↓
worker claims notification
        ↓
attempts increment
        ↓
Resend API
    ┌─────┴─────┐
 success       error
    ↓             ↓
  sent       queued/failed
```

Retry state is stored in PostgreSQL.

---

# 11. Module 1 — Booking & Visitor Management

## 11.1 Main capabilities

- Slot creation
- Slot lookup
- Visitor creation
- School group creation
- Booking lookup
- Cancellation
- Rescheduling
- Ticket retrieval
- Capacity validation

## 11.2 Capacity safety

The most important concurrency guarantee is the transaction around slot capacity.

The booking service uses a row lock equivalent to:

`SELECT ... FOR UPDATE`

The lock ensures that two concurrent booking requests do not both read the same remaining capacity and oversubscribe the slot.

### Example

Capacity:

`100`

Current booked:

`95`

Two requests arrive simultaneously:

- Request A wants 4
- Request B wants 4

Without locking, both could observe 5 remaining.

With the row lock:

1. A locks the slot and books 4.
2. B waits.
3. B re-reads the updated state.
4. Only 1 seat remains.
5. B is rejected.

This is a database correctness guarantee, not merely a frontend check.

## 11.3 Booking state

Current booking statuses:

- `pending`
- `confirmed`
- `cancelled`
- `rescheduled`
- `completed`

## 11.4 Database ownership invariant

Each booking must belong to exactly one owner:

```
individual:
visitor_id != NULL
school_group_id = NULL

school:
visitor_id = NULL
school_group_id != NULL
```

This is enforced with a PostgreSQL CHECK constraint.

---

# 12. Module 2 — Entry/Exit & Crowd Monitoring

## 12.1 Event model

Every entry/exit state change is persisted in `visit_events`.

Fields:

- id
- booking_id
- event_type
- visitor_count
- source
- scanned_at

## 12.2 Supported sources

- `staff`
- `gate`
- `scanner`

## 12.3 Duplicate protection

Two partial unique indexes enforce one entry and one exit per booking.

This provides database-level protection even if application logic is bypassed or a scanner retries.

## 12.4 Live crowd model

The current crowd is derived from bookings/events rather than stored as a manually edited global counter.

Conceptually:

`current crowd = visitors from valid entry events - visitors from valid exit events`

This allows the system to reconstruct state from durable records.

---

# 13. Module 3 — AI Visitor-Flow Prediction

## 13.1 Purpose

The prediction system estimates expected visitor volume for a future slot.

Inputs:

- capacity
- booking count
- booked visitors
- day of week
- slot hour
- booked occupancy

Output:

- predicted visitors
- predicted occupancy
- crowd level

## 13.2 Model

Current model:

`RandomForestRegressor`

Configured with:

- `n_estimators=200`
- `random_state=42`

## 13.3 Dataset construction

The dataset is built from:

- slots
- bookings
- visit events

Target selection:

### Observed target

If the slot has entry events:

`target_visitors = observed entry visitors`

### Booking fallback

If there are no entry events:

`target_visitors = booked visitors`

The generated dataset records:

`target_source = observed | booking_fallback`

This distinction is important because booking volume is not the same thing as observed attendance.

## 13.4 Current model limitation

The training script intentionally avoids presenting unreliable evaluation metrics when the observed dataset is too small.

Configured minimum:

`5 observed rows`

Below that threshold:

- model is trained on observed rows
- evaluation metrics are skipped
- no artificial accuracy claim is produced

### Engineering interpretation

The current prediction feature is a useful integration proof and operational prototype.

It should **not** yet be described as a validated forecasting model for production planning.

The next maturity step is collecting more observed historical visits and evaluating with a meaningful holdout strategy.

## 13.5 ML API

### Health

`GET /health`

### Prediction

`POST /predict`

Input:

```json
{
  "capacity": 100,
  "booking_count": 10,
  "booked_visitors": 78,
  "day_of_week": 0,
  "slot_hour": 10
}
```

The API clamps predicted visitors to the range:

`0 ≤ predicted_visitors ≤ capacity`

---

# 14. Module 4 — Authentication, RBAC & API Security

## 14.1 Authentication

Frontend authentication:

`@clerk/react`

Backend authentication:

`@clerk/express`

The frontend obtains a Clerk token and Axios injects it into the request.

## 14.2 Role-based access control

Backend authorization checks organization roles.

### Staff

Allowed roles:

- `org:member`
- `org:admin`

### Admin

Allowed role:

- `org:admin`

## 14.3 Admin-only operations

Currently include:

- Creating slots
- Changing slot status
- Analytics summary
- Notification monitoring API

## 14.4 Arcjet

Arcjet provides application-level request protection.

Current design:

- Development: DRY_RUN
- Production: LIVE
- Token bucket capacity/rate are configured in the backend middleware

The current implementation tracks requests by client IP.

## 14.5 Security headers and CORS

Express uses:

- Helmet
- CORS allow-list configuration

CORS is configured around the frontend origin rather than allowing arbitrary origins.

---

# 15. Module 5 — Reports & Analytics

## 15.1 Analytics endpoint

`GET /api/analytics/summary?from=YYYY-MM-DD&to=YYYY-MM-DD`

Admin-only.

## 15.2 Summary metrics

The analytics service exposes:

- capacity
- total bookings
- cancelled bookings
- booked visitors
- actual visitors
- booked utilization
- actual utilization
- attendance rate
- average visitors per booking

## 15.3 Peak analysis

The report identifies:

- peak day
- peak hours
- booking volume
- visitor volume

## 15.4 Daily analysis

Daily data supports:

- booked vs actual visitor comparison
- attendance analysis
- trend visualization

## 15.5 CSV export

Frontend exports include:

- Daily CSV
- Slots CSV

The exports use real newline formatting and are designed for spreadsheet-friendly downstream use.

---

# 16. Module 6 — Notifications & Email Delivery

## 16.1 Design goal

The booking operation should not depend on a third-party email provider being available during the request.

Therefore:

**booking transaction and email delivery are separate concerns.**

## 16.2 Notification outbox

The `notifications` table records the communication intent.

Key fields:

- booking_id
- channel
- event_type
- recipient_email
- subject
- body_text
- status
- attempts
- provider_message_id
- last_error
- sent_at
- notification_key
- created_at
- updated_at

## 16.3 Event types

- `booking_confirmed`
- `booking_cancelled`
- `booking_rescheduled`

## 16.4 Notification state machine

```
             ┌─────────┐
             │ queued  │
             └────┬────┘
                  │
             delivery
             attempt
          ┌───────┴────────┐
          │                │
       success           failure
          │                │
          v                v
       ┌──────┐       attempts < max?
       │ sent │          /        \
       └──────┘        yes        no
                        │          │
                        v          v
                     queued     failed
```

## 16.5 Retry policy

Current configuration:

- interval: 15 seconds
- batch size: 10
- maximum attempts: 3

The retry count is persisted in PostgreSQL.

## 16.6 Resend integration

The provider is isolated in `notificationDeliveryService.js`.

The implementation sends:

- From
- To
- Subject
- Plain text body

and supplies the notification key as the provider idempotency key.

## 16.7 Concurrency protection

The delivery service uses a PostgreSQL advisory lock around notification processing so multiple worker executions do not concurrently send the same notification.

The implementation intentionally avoids holding a database transaction open while waiting for the external Resend request.

This is important because external network latency should not occupy a database transaction for the duration of an email request.

## 16.8 Real provider verification

A real local verification produced:

- queued notification
- one delivery attempt
- sent status
- provider message ID
- sent timestamp
- no last error

The test used Resend's documented test recipient:

`delivered@resend.dev`

This proves the integration path works. It does not prove deliverability to arbitrary production domains.

---

# 17. Database Design

## 17.1 Tables

### slots

Represents a bookable time window.

Important constraints:

- positive capacity
- end time after start time
- booked count cannot exceed capacity
- unique date + start time

### visitors

Individual visitor profile.

Important constraints:

- unique email
- valid age group

### school_groups

School registration record.

Includes:

- coordinator
- school identity
- contact details
- student count
- staff count
- notes

### bookings

Central booking entity.

Contains:

- booking reference
- booking type
- owner
- slot
- visitor count
- booking status
- confirmation code
- timestamps

### visit_events

Immutable entry/exit events.

### notifications

Asynchronous communication state.

## 17.2 Indexing

Important indexes exist on:

- slot date
- booking slot
- booking visitor
- booking school group
- booking status
- visit event booking
- visit event timestamp
- notification status
- notification creation time
- notification booking

## 17.3 Triggers

Booking and notification records use `updated_at` triggers.

---

# 18. Backend API Reference

## Public / visitor-facing

### Slots

`GET /api/slots`

List slots.

`GET /api/slots/:id`

Get one slot.

### Visitor registration

`POST /api/visitors`

Create an individual visitor + booking.

### School registration

`POST /api/school-groups`

Create a school group + booking.

### Booking

`GET /api/bookings/:ref`

Lookup a booking.

`PATCH /api/bookings/:ref/cancel`

Cancel a booking.

`PATCH /api/bookings/:ref/reschedule`

Reschedule using `new_slot_id`.

### Tickets

`GET /api/tickets/:confirmationCode`

Retrieve ticket information.

---

## Staff APIs

### Visit events

`POST /api/visit-events`

Record entry/exit.

`GET /api/visit-events/:ref`

Get booking visit status.

`GET /api/visit-events/crowd`

Get live crowd information.

### Dashboard

`GET /api/dashboard/summary?date=YYYY-MM-DD`

Staff operational summary.

### Predictions

`GET /api/predictions/slots/:slotId`

Get ML visitor-flow prediction.

---

## Admin APIs

### Slot administration

`POST /api/slots`

Create slot.

`PATCH /api/slots/:id/status`

Change slot status.

### Analytics

`GET /api/analytics/summary?from=YYYY-MM-DD&to=YYYY-MM-DD`

Get reporting summary.

### Notifications

`GET /api/notifications`

List notification records.

Supported status filter:

- queued
- sent
- failed

`GET /api/notifications/stats`

Get delivery counts.

---

## Authentication

`GET /api/auth/me`

Get the current authenticated user/org context.

## Health

`GET /api/health`

Basic API health response.

---

# 19. Frontend Application Reference

Current major pages include:

- Home
- Slot Browser
- Visitor Registration
- School Registration
- Booking Lookup
- Ticket View
- Login
- Staff Dashboard
- Entry/Exit Scanner
- Prediction Dashboard
- Slot Management
- Analytics Dashboard

## 19.1 Public routes

```
/
 /slots
 /register
 /school-register
 /my-booking
 /ticket/:confirmationCode
 /login
```

## 19.2 Staff routes

```
/staff/dashboard
/staff/scanner
/staff/predictions
```

Protected with the frontend staff route wrapper.

## 19.3 Admin routes

```
/slots/manage
/admin/analytics
```

Protected with the frontend admin route wrapper.

The backend still performs the authoritative authorization check.

---

# 20. Frontend API Integration

The frontend uses a shared Axios client.

Behavior:

1. Base URL comes from `VITE_API_URL`.
2. Authentication token is fetched from Clerk.
3. Authorization header is injected.
4. API errors are normalized into JavaScript `Error` instances.

This centralizes:

- API URL configuration
- Authentication headers
- Request timeout
- Error extraction

---

# 21. Environment Configuration

## Backend

Required or relevant variables:

```env
PORT=5000
NODE_ENV=development
DATABASE_URL=postgresql://...
CLIENT_URL=http://localhost:5173

CLERK_SECRET_KEY=sk_test_...

ARCJET_KEY=ajkey_...
ARCJET_MODE=DRY_RUN

ML_API_URL=http://127.0.0.1:8000

RESEND_API_KEY=re_...
RESEND_FROM_EMAIL=onboarding@resend.dev

NOTIFICATION_WORKER_INTERVAL_MS=15000
NOTIFICATION_MAX_ATTEMPTS=3
NOTIFICATION_BATCH_SIZE=10
```

### Secret handling

Never commit:

- Clerk secret key
- Resend API key
- production database credentials

Use `.env` locally and platform secret management in production.

## Frontend

The frontend requires:

```env
VITE_API_URL=http://localhost:5000
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
```

The Clerk publishable key may be public to the client. Secret keys must remain backend-only.

---

# 22. Local Development

## 22.1 Backend

```powershell
cd D:\Project\CrowdCast\server
npm install
npm run migrate
npm run dev
```

## 22.2 Frontend

```powershell
cd D:\Project\CrowdCast\client
npm install
npm run dev
```

Default frontend:

`http://localhost:5173`

Default backend:

`http://localhost:5000`

## 22.3 ML service

From project root:

```powershell
cd ml
python -m pip install -r requirements.txt
cd ..
python ml/api.py
```

Default ML service:

`http://127.0.0.1:8000`

---

# 23. Database Migration

The current schema is applied with:

```powershell
cd D:\Project\CrowdCast\server
npm run migrate
```

The migration process applies:

`database/schema.sql`

The migration is currently designed around `CREATE TABLE IF NOT EXISTS`, indexes, functions, and triggers.

Before production use, formal versioned migrations should replace the single-schema bootstrap approach.

---

# 24. Testing Strategy

## 24.1 Backend automated tests

Framework:

- Jest
- Supertest

Current full suite:

```
8 test suites
46 tests
0 failures
```

## 24.2 Test categories

### Module 1

- slot creation
- validation
- duplicate slot
- visitor registration
- capacity rules
- school registration
- booking lookup
- cancellation

### Module 2

- entry
- duplicate entry
- exit
- invalid exit
- live crowd

### Module 3

- prediction responses
- missing slot
- unavailable ML service
- timeout behavior

### Module 4

- protected access
- admin/staff authorization

### Module 5

- analytics date validation
- analytics responses

### Module 6

- notification API
- notification statistics
- delivery success
- retry behavior
- final failure
- skipped non-queued notification
- batch ordering

## 24.3 Real database verification

The project has also been verified through temporary integration scripts against the actual PostgreSQL environment.

Verified:

- booking + outbox transaction
- notification persisted as queued
- notification worker delivery
- Resend provider ID persistence

## 24.4 Test interpretation

A passing automated suite proves the tested behaviors under the tested environment.

It does not automatically prove:

- production traffic capacity
- production email deliverability
- ML forecasting accuracy
- multi-region reliability
- disaster recovery
- end-user accessibility compliance

These require separate validation.

---

# 25. Reliability and Failure Handling

## 25.1 Booking reliability

Primary controls:

- transactions
- row-level locks
- database constraints
- capacity checks

## 25.2 Scanner reliability

Primary controls:

- booking-state validation
- unique entry/exit indexes
- immutable visit events
- repeated scan rejection

## 25.3 ML reliability

The Express API treats ML service failures as explicit service errors.

Failure categories include:

- model unavailable
- ML API unavailable
- ML API timeout
- invalid model response

The staff application receives an explicit error state rather than silently showing false values.

## 25.4 Notification reliability

Email delivery failure does not invalidate a confirmed booking because delivery happens after the outbox record exists.

The system records:

- attempt count
- last error
- provider ID
- sent timestamp
- failed/queued state

## 25.5 Transaction boundaries

An important design rule is:

> Keep database transactions around database state changes, not external network calls.

Therefore the worker claims notification state before calling Resend and does not keep the database transaction open while waiting for the provider.

---

# 26. Security Model

## 26.1 Authentication

Clerk validates identity.

## 26.2 Authorization

Organization roles define capabilities.

## 26.3 API protection

Arcjet protects requests against excessive traffic.

## 26.4 HTTP hardening

Helmet adds standard security headers.

## 26.5 CORS

Only the configured frontend origin is allowed.

## 26.6 Input validation

Express-validator checks:

- date formats
- time formats
- integers
- ranges
- email syntax
- mobile number syntax
- allowed enum values

## 26.7 Database protection

PostgreSQL constraints protect application invariants even if application-layer validation is bypassed.

---

# 27. Observability and Operations

Current application-level logging includes:

- HTTP request logs through Morgan
- structured error logging
- database query duration logs in development
- Arcjet warnings
- notification worker status
- provider delivery results

Example notification worker signal:

```
[NotificationWorker] batch completed: { sent: 1 }
```

## Recommended next observability layer

For production:

- structured JSON logs
- request IDs
- centralized log aggregation
- error tracking
- database connection monitoring
- worker metrics
- delivery-rate metrics
- alerting for failed notifications

---

# 28. Operational Metrics

The current system can support tracking of:

| Metric | Meaning |
|---|---|
| Booking success rate | Successful booking operations / attempts |
| Capacity rejection rate | Requests rejected because slots are full |
| Entry rate | Visitor entries by slot/date |
| Attendance rate | Actual visitors / booked visitors |
| Live crowd | Visitors currently inside |
| Prediction usage | Number of prediction requests |
| Prediction error | Actual vs predicted visitors |
| Notification success rate | Sent / attempted notifications |
| Notification retry rate | Notifications requiring multiple attempts |
| Notification failure rate | Permanently failed notifications |
| Analytics usage | Number of report requests |

### Suggested production targets

These are engineering targets, not current measured results:

- Booking API success: ≥ 99%
- Notification successful delivery: ≥ 99% provider acceptance
- Permanent notification failure: < 1%
- API 5xx rate: < 1%
- Prediction service availability: ≥ 99%
- Attendance calculation discrepancy: 0 unexplained records

---

# 29. Known Limitations and Risks

## P1 — ML data maturity

The model currently has insufficient observed history for meaningful statistical evaluation.

**Impact:** Predictions may not generalize.

**Plan:** Collect more entry-event history, retrain, evaluate using held-out data, and track MAE/RMSE over time.

## P1 — Notification administration UI

Notification state is available through the admin API but there is currently no dedicated admin notification page.

**Impact:** Operators need API-level access to inspect queue state.

**Plan:** Build a notification monitoring dashboard.

## P1 — Email sender/domain setup

The Resend integration has been verified with a test recipient, but production sending should use a verified organizational domain/sender.

**Impact:** Production deliverability and sender identity are not yet fully operationalized.

**Plan:** Verify the production domain and configure production sender identity.

## P1 — Worker deployment model

The repository supports both deployment topologies. The budget-conscious staging/demo mode sets `NOTIFICATION_WORKER_ENABLED=true` on the API so the outbox is processed inside the existing API service without another Render resource. The isolated production mode sets the API flag to `false` and runs `npm run worker` as a separate process/deployment unit; this improves independent scaling and recovery but requires additional paid worker compute.

**Impact:** API and notification processing can now scale and recover independently while sharing the same delivery service and PostgreSQL state.

**Operational requirement:** The deployment must run exactly one intended worker process per worker replica set; the API should not also run the embedded worker in production.

## P2 — Bootstrap-style database migration

The project currently applies a consolidated schema file.

**Impact:** Fine for development but less suitable for long-lived production schema evolution.

**Plan:** Adopt versioned, reversible migrations.

## P2 — Observability depth

The system has useful application logs but does not yet implement full centralized observability.

**Status:** Structured JSON logs, request correlation IDs, persisted notification-worker heartbeat metrics, and threshold-based notification alert conditions are implemented. External log aggregation, error tracking, and outbound alert delivery still require configuration.

## P2 — Frontend bundle size

**Implemented:** Route-level lazy loading is merged to `main` in PR #21. The build now emits page-specific chunks and defers the QR scanner bundle until its route is opened.

**Remaining opportunity:** Review the scanner chunk separately if browser performance measurements justify additional splitting.

---

## Automated CI

A GitHub Actions workflow is defined on the CI hardening branch and is intended to become the repository's standard regression gate for `main`.

Backend CI provisions PostgreSQL 16, installs Node.js 24 dependencies with `npm ci`, runs the versioned migration baseline, verifies a second migration is idempotent, and executes the full Jest/Supertest suite.

Frontend CI installs Node.js 24 dependencies with `npm ci`, runs Oxlint, and performs the Vite production build.

The workflow runs for pull requests targeting `main`, pushes to `main`, and manual dispatch. This provides automated regression coverage; it does not replace production integration, provider, load, or deployment verification.

# 30. Engineering Readiness Assessment

This section follows the same baseline-oriented style used in the project's Trip Planner engineering reviews: prioritize measurable implementation evidence over feature count.

| Category | Current assessment | Evidence |
|---|---|---|
| Product foundation | Strong MVP | End-to-end booking, entry, analytics and prediction flows exist |
| Backend architecture | Good | Routes/controllers/services are separated |
| Database correctness | Strong | Transactions, row locking, constraints, indexes |
| Authentication | Good | Clerk + backend RBAC |
| Security baseline | Good | Helmet + CORS + Arcjet + validation |
| Notifications | Good prototype | Outbox + worker + retries + Resend verification |
| ML maturity | Experimental | Pipeline exists, but data volume is currently limited |
| Automated testing | Strong for current scope | 11 suites / 65 tests passing locally on the notification requeue hardening branch; GitHub Actions validates the repository regression on PRs and main pushes |
| Production observability | Partially implemented | Structured JSON API/worker logs, request IDs, persisted worker metrics, and admin notification alert conditions; external aggregation/delivery remain |
| Production deployment model | Improved, not complete | Dedicated worker mode and versioned migrations exist; process-manager/deployment validation and centralized monitoring remain |
| Admin notification UX | Implemented | Admin Notification Center UI is implemented and verified |

## Current decision

### Controlled development: GO

The current implementation is suitable for continued development, demonstrations, local integration testing, and controlled functional validation.

### Production scale: HOLD

Before production-scale deployment, the project should complete:

1. Render deployment creation and runtime validation
2. Production email sender/domain verification
3. Larger ML history and actual model evaluation
4. Centralized log aggregation and external alert delivery (built-in structured logs and notification alert conditions are implemented; external destinations remain to be configured)
5. Production load/concurrency testing

---

## 30.1 Readiness Scorecard

This scorecard follows the same evidence-first baseline style used in the Trip Planner engineering review: feature breadth alone does not determine readiness; reliability, security, test evidence, data maturity, and operational controls are assessed separately.

| Category | Assessment | Evidence / rationale |
|---|---|---|
| Product value & differentiation | Strong | Booking + occupancy + prediction + analytics + notifications form a coherent operational workflow |
| Architecture & code organization | Good | Routes, controllers, services, middleware, worker, and ML service boundaries are established |
| Engineering correctness | Strong | Transactions, row locks, database constraints, event uniqueness, retries, and automated regression coverage |
| Security & abuse resistance | Good | Clerk authentication, backend RBAC, Helmet, CORS, validation, and Arcjet |
| ML maturity | Experimental | Prediction pipeline is implemented, but observed attendance history is still limited |
| Notification reliability | Good prototype | Outbox, worker, bounded retries, provider ID persistence, idempotency, and real Resend verification |
| Scalability & operations | Needs work | Worker topology, observability, migration strategy, and production load testing remain |
| Production readiness | Hold | Several operational hardening items remain before production-scale rollout |

### P0 — Required before production-scale rollout

**P0-1 — Production worker topology**  
**Both modes implemented; budget-conscious staging enabled.** The API can host the worker with `NOTIFICATION_WORKER_ENABLED=true` or disable it with `NOTIFICATION_WORKER_ENABLED=false` when a separate `npm run worker` deployment is provisioned. The current budget-conscious Render Blueprint uses the embedded mode. A paid standalone worker remains an optional scale-out choice.

**P0-2 — Render deployment validation**  
**Budget-conscious staging topology deployed; additional validation remains.** The budget-conscious Blueprint defines three services: the API, ML web service, and static frontend. Notification processing is embedded in the existing API (`NOTIFICATION_WORKER_ENABLED=true`), avoiding a separately billed Background Worker. The API's `/api/ready` check verifies PostgreSQL connectivity; `/api/health` remains a lightweight liveness route. The staging API redeployed successfully after enabling the embedded worker, and its logs confirmed `notification.worker.started` with a 15-second interval. The ML service previously completed a successful boot and loaded a model artifact, but the observed history was only seven rows, so statistical evaluation and peak-period forecasts remain disabled. Render Free web services can sleep while idle; the API now maps an upstream ML HTTP 429 to a retryable HTTP 503 and supplies `Retry-After` (60 seconds by default) so clients can retry after wake-up. Runtime smoke tests and the real notification-delivery flow still need to be verified against the current staging deployment. The optional dedicated worker remains a paid scale-out topology.

**P0-3 — Production email identity**  
The Resend integration is verified with the provider test recipient. Production operation still requires a verified sending domain/address and corresponding production environment configuration.

**P0-4 — Operational observability**  
**Partially implemented.** API and worker output use structured JSON logs with request correlation IDs and credential redaction. The notification health endpoint exposes threshold-based alerts for missing/stale heartbeats, repeated worker failures, excessive queued notifications, and old queued notifications. Before production-scale use, configure external log aggregation, error tracking, outbound alert destinations, and database connection monitoring, then verify that alert ownership and response procedures are clear.

### P1 — Important stabilization work

**P1-1 — ML evaluation baseline**  
Collect additional observed attendance history and evaluate the model with a holdout/temporal validation strategy before using predictions as operational planning metrics.

**P1-2 — Admin notification UI**  
**Implemented.** The Notification Center exposes queue statistics, delivery status filtering, delivery details, and failed-notification requeue actions.

**P1-3 — Load and concurrency testing**  
Explicitly test concurrent booking attempts, scanner bursts, analytics queries, and worker processing under realistic load.

### Re-grading rule

Treat this document as a living engineering baseline. After each material remediation, rerun the relevant tests or integration checks, record the evidence, and update the readiness assessment. Do not increase the readiness status merely because another feature was added; increase it when reliability, security, data quality, or operational readiness measurably improves.

# 31. Acceptance Criteria by Module

## Module 1 acceptance criteria

- A valid slot can be created.
- Invalid slot input is rejected.
- Duplicate slots are rejected.
- Visitor registration creates a booking.
- School registration creates a booking.
- Capacity cannot be exceeded.
- Booking lookup works.
- Cancellation restores capacity.
- Rescheduling validates destination capacity.

## Module 2 acceptance criteria

- Valid booking can be checked in.
- Duplicate entry is rejected.
- Exit requires a valid entry.
- Duplicate exit is rejected.
- Live crowd reflects current event state.
- Scanner can process QR references.

## Module 3 acceptance criteria

- Dataset generation runs against PostgreSQL.
- Observed events are preferred as targets.
- Booking fallback is explicit.
- Model can be trained.
- FastAPI health endpoint works.
- Prediction endpoint validates input.
- Express can consume predictions.
- Prediction failures are surfaced explicitly.

## Module 4 acceptance criteria

- Unauthenticated protected requests are rejected.
- Staff role can access staff functionality.
- Staff cannot perform admin-only mutations.
- Admin can perform admin-only operations.
- Clerk token reaches backend.
- Arcjet protection is active according to environment mode.

## Module 5 acceptance criteria

- Admin can query a valid date range.
- Invalid ranges are rejected.
- Summary metrics are correct.
- Peak day/hour data is returned.
- Daily data is returned.
- CSV exports contain actual line breaks and valid records.

## Module 6 acceptance criteria

- Booking confirmation queues notification.
- Cancellation queues notification.
- Reschedule queues notification.
- Provider is not called inside the booking transaction.
- Worker delivers queued messages.
- Successful delivery becomes `sent`.
- Provider message ID is persisted.
- Failed delivery increments attempts.
- Retry remains `queued` while attempts remain.
- Final failure becomes `failed`.
- Reprocessing non-queued notification is skipped.
- Idempotency key is stable for the notification record.
- Real Resend delivery works.
- Admin can open the Notification Center.
- Notification totals and status counts are visible.
- Admin can filter the delivery log by notification status.
- Admin can refresh notification state without leaving the page.
- The Notification Center displays booking reference, event type, recipient, attempts, provider ID, and last error where available.
- Admin can requeue a failed notification and the next worker cycle can attempt delivery again.
- Sent and queued notifications cannot be manually requeued.

---

# 32. Future Roadmap

## Phase A — Operationalize Module 6

- Production sender domain
- Production notification observability

## Phase B — Reliability hardening

- Structured logging
- Metrics
- Alerts

## Phase C — ML maturity

- More historical attendance
- Feature expansion
- Proper train/test or temporal validation
- MAE/RMSE monitoring
- Model versioning
- Prediction confidence/range

## Phase D — Product expansion

Possible future capabilities:

- visitor self-service email history
- SMS/WhatsApp notifications
- attendance reports
- school-level reporting
- multi-venue support
- staff audit logs
- configurable slot policies
- peak-crowd alerts
- operational forecasting

These are future proposals, not current implemented capabilities.

---

# 33. Project Demonstration Flow

A strong product demonstration should follow this order:

### 1. Public booking

Open the visitor flow, choose a slot, and register.

### 2. Ticket

Show the confirmation code and QR ticket.

### 3. Staff authentication

Sign in through Clerk and open the staff dashboard.

### 4. Scanner

Scan the QR code and demonstrate entry.

### 5. Live crowd

Show the crowd count updating.

### 6. Exit

Scan the same booking for exit and show occupancy recovery.

### 7. Prediction

Open the prediction dashboard and demonstrate future-slot prediction.

### 8. Analytics

Open the admin analytics dashboard and demonstrate:

- utilization
- attendance
- peak day
- peak hour
- CSV export

### 9. Notification architecture

Demonstrate that a booking creates a queued notification and the worker delivers it through Resend.

This sequence demonstrates the complete product value chain rather than isolated screens.

---

# 34. Interview / Project Explanation Guide

## 34.1 One-minute explanation

> CrowdCast is a full-stack visitor management and crowd-intelligence platform for a Science Express-style exhibition. I built the system around transactional booking and capacity management, QR ticketing, staff entry/exit tracking, live crowd monitoring, machine-learning-based visitor-flow prediction, Clerk RBAC, analytics, and asynchronous email notifications. PostgreSQL acts as the source of truth, Express provides the REST API, React handles the user and staff interfaces, Python/FastAPI serves the ML model, and Resend handles email delivery through an outbox and worker. The key engineering focus was correctness under concurrent bookings, separation of responsibilities, and failure-safe integration with external providers.

## 34.2 Strong engineering talking points

### Why PostgreSQL?

Because booking/capacity and event state require strong consistency, constraints, transactions, and row locking.

### Why use an outbox?

Because email provider availability should not determine whether a booking succeeds.

### Why use a worker?

Because external delivery is asynchronous and retryable.

### Why use Clerk?

Because identity and organization membership are specialized authentication concerns, while CrowdCast maps organization roles to application permissions.

### Why FastAPI?

Because the model pipeline is Python-native while the main application remains Node/React.

### Why Random Forest?

Because the current feature space is small and tabular, making a tree ensemble a practical baseline before introducing more complex models.

### What is the biggest current ML weakness?

The observed dataset is too small for trustworthy generalization and evaluation. The pipeline explicitly avoids pretending otherwise.

### What is the biggest current production gap?

Operational hardening: runtime-validated worker lifecycle, observability, migration strategy, and larger ML history. The current staging setup uses the embedded worker; an isolated paid worker is an optional scale-out step.

---

# 35. Source Files Reviewed

The current engineering baseline was reviewed against the repository implementation, including:

### Frontend

- `client/package.json`
- `client/src/App.jsx`
- `client/src/main.jsx`
- `client/src/api/index.js`
- `client/src/pages/VisitorRegistration.jsx`
- `client/src/pages/SchoolRegistration.jsx`
- `client/src/pages/BookingLookup.jsx`
- `client/src/pages/TicketView.jsx`
- `client/src/pages/EntryExitScanner.jsx`
- `client/src/pages/PredictionDashboard.jsx`
- `client/src/pages/StaffDashboard.jsx`
- `client/src/pages/AnalyticsDashboard.jsx`
- `client/src/pages/SlotManage.jsx`
- `client/src/components/auth/ProtectedRoute.jsx`
- `client/src/components/auth/AdminRoute.jsx`
- `client/src/components/auth/ClerkApiBridge.jsx`

### Backend

- `server/package.json`
- `server/server.js`
- `server/src/routes/*.js`
- `server/src/controllers/*.js`
- `server/src/services/*.js`
- `server/src/middleware/auth.js`
- `server/src/middleware/arcjet.js`
- `server/src/middleware/errorHandler.js`
- `server/src/workers/notificationWorker.js`
- `server/src/services/notificationDeliveryService.js`
- `server/src/services/notificationService.js`
- `server/src/db/migrate.js`
- `server/tests/migrations.test.js`

### Database

- `database/schema.sql`
- `database/migrations/001_initial_schema.sql`
- `database/migrations/README.md`

### ML

- `ml/api.py`
- `ml/requirements.txt`
- `ml/scripts/build_dataset.py`
- `ml/scripts/train_model.py`
- `ml/scripts/predict.py`

### Tests

- `server/tests/module1.test.js`
- `server/tests/module2.test.js`
- `server/tests/module3.test.js`
- `server/tests/authorization.test.js`
- `server/tests/dashboard.test.js`
- `server/tests/analytics.test.js`
- `server/tests/notifications.test.js`
- `server/tests/notificationDelivery.test.js`

---

# 36. Quick Reference

## Run backend

```powershell
cd D:\Project\CrowdCast\server
npm run dev
```

## Run frontend

```powershell
cd D:\Project\CrowdCast\client
npm run dev
```

## Run migrations

```powershell
cd D:\Project\CrowdCast\server
npm run migrate
```

## Run all backend tests

```powershell
cd D:\Project\CrowdCast\server
npm test
```

## Run notification delivery tests

```powershell
npm test -- --runInBand tests/notificationDelivery.test.js
```

## Run ML service

```powershell
cd D:\Project\CrowdCast
.\\ml\\.venv\\Scripts\\python.exe -m pip install -r .\\ml\\requirements.txt
.\\ml\\.venv\\Scripts\\python.exe -m ml.api
```

Health check:

```powershell
curl.exe http://127.0.0.1:8000/health
```

## Verify database connectivity

```powershell
node -e "require('dotenv').config(); const { pool } = require('./src/db/pool'); pool.query('SELECT NOW() AS now').then(r => console.log(r.rows[0])).catch(console.error).finally(() => pool.end())"
```

---

# 37. Final Engineering Position

CrowdCast has progressed beyond a simple booking CRUD application.

The current architecture contains four distinct engineering layers:

```
Product workflows
      ↓
Transactional operational backend
      ↓
Intelligence + analytics
      ↓
Asynchronous provider integrations
```

The strongest architectural decisions currently are:

1. PostgreSQL remains the system of record.
2. Booking capacity is protected transactionally.
3. Entry/exit is event-based and idempotent.
4. Authorization is enforced on the backend.
5. ML is isolated into a Python service.
6. Email delivery is decoupled through an outbox.
7. Automated tests cover every implemented module.
8. External provider behavior is explicitly represented in application state.

The project is therefore in a good **controlled-development / demonstration-ready** state.

The next engineering priority is not adding another unrelated feature. It is completing the operational surface around Module 6, strengthening production deployment boundaries, and increasing the amount of observed attendance data available to the ML pipeline.

---

## Appendix A — Current Verified Evidence

### Backend regression

Current verified result:

```
Test Suites: 9 passed, 9 total
Tests:       51 passed, 51 total
```

### Database migration verification

Verified against the development PostgreSQL database:

```
001_initial_schema.sql -> applied successfully
Second migration run  -> database already up to date
Migration tests       -> 5 passed
```

The versioned runner uses `schema_migrations`, PostgreSQL advisory locking, transactional application, and SHA-256 checksums. Applied migration files are treated as immutable.

### Frontend production build

Current verified result:

```
✓ 414 modules transformed.
✓ built successfully with Vite 8.2.2
```

The build also reports that the main JavaScript chunk is larger than 500 kB after minification. This is a performance/code-splitting optimization item, not a build failure.

### Runtime integration verification

Current local verification:

```
FastAPI /health       -> 200, model_loaded=true
FastAPI /predict      -> 200 OK
Express prediction   -> successful response path
Prediction dashboard  -> visually verified
```

### Notification unit tests

Current verified result:

```
Test Suites: 1 passed, 1 total
Tests:       5 passed, 5 total
```

### Real notification flow

Verified locally:

```
notification status: queued → sent
attempts: 0 → 1
provider_message_id: populated
last_error: null
```

### Database connectivity

Verified through:

`SELECT NOW()`

### Important evidence boundary

All results above are development/integration verification evidence. They should not be interpreted as proof of production availability, deliverability, capacity, or ML accuracy.

---

## Appendix B — Documentation Maintenance Rule

This document should be updated whenever one of the following changes:

- a module is completed
- an endpoint changes
- the database schema changes
- authentication/RBAC changes
- a dependency changes materially
- a production integration changes
- a test baseline changes
- a major reliability/security issue is discovered
- a module moves from branch to `main`

When updating the document:

1. Record the implementation evidence.
2. Distinguish verified behavior from planned behavior.
3. Do not claim ML accuracy without measured evaluation.
4. Do not claim production readiness from local tests alone.
5. Record major risks rather than hiding them behind feature counts.

**CrowdCast Engineering Documentation v1.0**
