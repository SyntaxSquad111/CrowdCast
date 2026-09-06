# Science Express — Visitor Management System

**B.Tech Final Year Project**  
Project IDs: **WD-02 & AIML-01** · SKIT Jaipur

A web-based visitor management system for the Science Express mobile science exhibition,  
with AI-based visitor prediction (ML module in a future phase).

---

## Module 1: Visitor Registration & Slot Management

### Functionality Implemented

| # | Functionality | Status |
|---|---------------|--------|
| 1 | Visitor Registration | ✅ |
| 2 | School Group Registration | ✅ |
| 3 | Slot Creation (Staff UI) | ✅ |
| 4 | Ticket Generation (with QR) | ✅ |
| 5 | Capacity Validation (transactional) | ✅ |
| 6 | Booking Management (lookup/cancel/reschedule) | ✅ |
| 7 | Module Testing (Jest + Supertest) | ✅ |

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

## Project Structure

```
CrowdCast/
├── client/         React frontend
├── server/         Express backend
├── database/       schema.sql (master schema)
└── Document.md
```

---

## Prerequisites

- Node.js v18 or later
- A Neon PostgreSQL account (free tier works)

---

## Setup

### 1. Clone and install

```bash
# Install server dependencies
cd server
npm install

# Install client dependencies
cd ../client
npm install
```

### 2. Configure environment variables

**Server:**
```bash
# In server/
cp .env.example .env
# Edit .env and set:
# DATABASE_URL=your-neon-connection-string
# CLIENT_URL=http://localhost:5173
```

Your Neon connection string looks like:
```
postgresql://user:password@ep-xxx-xxx.region.aws.neon.tech/dbname?sslmode=require
```
Find it in: Neon Dashboard → Your Project → Connection Details → Connection string

**Client:**
```bash
# In client/
cp .env.example .env
# VITE_API_URL is already set to http://localhost:5000
# Only change this if your backend runs on a different port
```

### 3. Run database migrations

```bash
# From server/
npm run migrate
```

This applies `database/schema.sql` to your Neon database, creating all tables.

### 4. Start the development servers

**Terminal 1 — Backend:**
```bash
cd server
npm run dev
# Running on http://localhost:5000
```

**Terminal 2 — Frontend:**
```bash
cd client
npm run dev
# Running on http://localhost:5173
```

Open **http://localhost:5173** in your browser.

---

## Creating Your First Slot

Before visitors can book, a staff member must create at least one slot:

1. Go to **http://localhost:5173/slots/manage**
2. Enter a date (today or future), start time, end time, and capacity
3. Click **Create Slot**
4. The slot is now visible to visitors on the booking form

---

## Running Tests

Tests require a live database connection (`DATABASE_URL` in `server/.env`).

```bash
cd server
npm test
```

Tests cover:
- Slot creation (valid, invalid, duplicate)
- Visitor registration (valid, missing fields, bad email/mobile)
- Capacity validation (within, at limit, exceeding)
- School group registration
- Booking management (lookup, cancel, reschedule)
- Ticket retrieval by confirmation code

---

## API Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| GET | `/api/health` | Health check |
| GET | `/api/slots` | List slots (filter by `?date=YYYY-MM-DD`) |
| GET | `/api/slots/:id` | Get single slot |
| POST | `/api/slots` | Create slot |
| PATCH | `/api/slots/:id/status` | Update slot status |
| POST | `/api/visitors` | Register visitor + create booking |
| POST | `/api/school-groups` | Register school group + create booking |
| GET | `/api/bookings/:ref` | Look up booking by reference |
| PATCH | `/api/bookings/:ref/cancel` | Cancel booking |
| PATCH | `/api/bookings/:ref/reschedule` | Reschedule booking |
| GET | `/api/tickets/:confirmationCode` | Get ticket data (Module 2 integration point) |

---

## Future Modules

| Module | Description | Integration Points |
|--------|-------------|-------------------|
| Module 2 | Entry/Exit Tracking & Live Crowd Monitoring | `GET /api/tickets/:code`, `bookings.id`, `slots.id` |
| Module 3 | AI Visitor Flow Prediction (Python/Scikit-learn) | `bookings` table → ML pipeline |
| Module 4 | Admin Dashboard, Auth, Alerts | All current routes get auth middleware |
