'use strict';

jest.mock('../src/middleware/auth', () => ({
  requireStaffAccess: (req, res, next) => next(),
  requireAdminAccess: (req, res, next) => next(),
  requireClerkAuth: (req, res, next) => next(),
}));

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const request = require('supertest');
const { randomUUID } = require('crypto');
const app = require('../server');
const { pool } = require('../src/db/pool');

jest.setTimeout(30000);

const runId = randomUUID();
const visitorEmail = `stale-occupancy-${runId}@test.scienceexpress`;
let slotId;
let bookingRef;

function timeString(seconds) {
  const hour = Math.floor(seconds / 3600);
  const minute = Math.floor((seconds % 3600) / 60);
  const second = seconds % 60;
  return [hour, minute, second].map((value) => String(value).padStart(2, '0')).join(':');
}

beforeAll(async () => {
  const dateResult = await pool.query('SELECT CURRENT_DATE::text AS date');
  const date = dateResult.rows[0].date;
  const startSeconds = Math.floor(Math.random() * (22 * 60 * 60));
  const slot = await pool.query(
    `INSERT INTO slots (date, start_time, end_time, capacity, booked_count, status)
     VALUES ($1, $2, $3, 20, 0, 'available')
     RETURNING id`,
    [date, timeString(startSeconds), timeString(startSeconds + 60)],
  );
  slotId = slot.rows[0].id;

  const registration = await request(app).post('/api/visitors').send({
    full_name: 'Stale Occupancy Test',
    email: visitorEmail,
    mobile: '9123456789',
    age_group: 'adult',
    city: 'Test',
    slot_id: slotId,
    visitor_count: 2,
  });
  expect(registration.status).toBe(201);
  bookingRef = registration.body.data.booking.booking_ref;
});

afterAll(async () => {
  if (slotId) {
    await pool.query(
      'DELETE FROM notifications WHERE booking_id IN (SELECT id FROM bookings WHERE slot_id = $1)',
      [slotId],
    );
    await pool.query(
      'DELETE FROM visit_events WHERE booking_id IN (SELECT id FROM bookings WHERE slot_id = $1)',
      [slotId],
    );
    await pool.query('DELETE FROM bookings WHERE slot_id = $1', [slotId]);
    await pool.query('DELETE FROM slots WHERE id = $1', [slotId]);
  }
  await pool.query('DELETE FROM visitors WHERE email = $1', [visitorEmail]);
  await pool.end();
});

test('stale entry scans from a previous day do not inflate current live occupancy', async () => {
  const before = await request(app).get('/api/visit-events/crowd');
  expect(before.status).toBe(200);
  const baseline = before.body.data.current_crowd;

  const entry = await request(app).post('/api/visit-events').send({
    booking_ref: bookingRef,
    event_type: 'entry',
    source: 'scanner',
  });
  expect(entry.status).toBe(201);

  const afterEntry = await request(app).get('/api/visit-events/crowd');
  expect(afterEntry.status).toBe(200);
  expect(afterEntry.body.data.current_crowd).toBe(baseline + 2);
  expect(afterEntry.body.data.slots.find((slot) => Number(slot.id) === Number(slotId)).live_count).toBe(2);

  await pool.query(
    "UPDATE visit_events SET scanned_at = NOW() - INTERVAL '1 day' WHERE booking_id = (SELECT id FROM bookings WHERE booking_ref = $1) AND event_type = 'entry'",
    [bookingRef],
  );

  const afterStaleScan = await request(app).get('/api/visit-events/crowd');
  expect(afterStaleScan.status).toBe(200);
  expect(afterStaleScan.body.data.current_crowd).toBe(baseline);
  expect(afterStaleScan.body.data.slots.find((slot) => Number(slot.id) === Number(slotId)).live_count).toBe(0);
});
