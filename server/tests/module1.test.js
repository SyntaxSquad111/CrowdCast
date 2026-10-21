'use strict';

// Module 4 authentication is covered separately; business-flow tests use a mocked staff identity.
jest.mock('../src/middleware/auth', () => ({
  requireStaffAccess: (req, res, next) => next(),
  requireAdminAccess: (req, res, next) => next(),
  requireClerkAuth: (req, res, next) => next(),
}));

/**
 * Tests: Slot Service
 * 
 * These tests run against a real PostgreSQL connection.
 * Set DATABASE_URL in server/.env before running.
 * 
 * Run: npm test
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const request = require('supertest');
const app = require('../server');
const { pool } = require('../src/db/pool');
const { createBookingManagementToken } = require('../src/utils/bookingManagementToken');

process.env.BOOKING_MANAGEMENT_SECRET = 'test-only-booking-management-secret-32-bytes-minimum';

function tokenForBooking(booking) {
  return createBookingManagementToken({
    bookingId: booking.id,
    bookingRef: booking.booking_ref,
    expiresAt: Math.floor(Date.now() / 1000) + 3600,
    version: Number(booking.management_version || 1),
    notificationId: 12345,
  });
}

// Increase default timeout to 30s because Neon DB calls can sometimes take a few seconds
jest.setTimeout(30000);

// Remove leftovers from an earlier interrupted test run before creating new fixtures.
beforeAll(async () => {
  await cleanupTestSlots();
});

// Test helpers
async function createTestSlot(overrides = {}) {
  const defaults = {
    date: '2099-12-01',
    start_time: '10:00',
    end_time: '11:00',
    capacity: 100,
  };
  const data = { ...defaults, ...overrides };
  const res = await request(app)
    .post('/api/slots')
    .send(data);
  return res.body.data;
}

async function cleanupTestSlots() {
  await pool.query(
    `DELETE FROM visit_events
     WHERE booking_id IN (
       SELECT b.id
       FROM bookings b
       JOIN slots s ON s.id = b.slot_id
       WHERE s.date = '2099-12-01'
     )`
  );
  await pool.query(
    `DELETE FROM bookings
     WHERE slot_id IN (
       SELECT id FROM slots WHERE date = '2099-12-01'
     )`
  );
  await pool.query(
    `DELETE FROM visitors
     WHERE email LIKE '%@test.scienceexpress'
        OR email LIKE '%@cap.scienceexpress'`
  );
  await pool.query(
    `DELETE FROM school_groups
     WHERE school_email LIKE '%@school.test'`
  );
  await pool.query("DELETE FROM slots WHERE date = '2099-12-01'");
}

afterAll(async () => {
  await cleanupTestSlots();
  await pool.end();
});

// ══════════════════════════════════════════════════════════
describe('Slot Creation', () => {
  afterEach(() => cleanupTestSlots());

  test('creates a valid slot', async () => {
    const res = await request(app)
      .post('/api/slots')
      .send({ date: '2099-12-01', start_time: '10:00', end_time: '11:00', capacity: 50 });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.date).toBe('2099-12-01');
    expect(res.body.data.capacity).toBe(50);
    expect(res.body.data.booked_count).toBe(0);
    expect(res.body.data.status).toBe('available');
  });

  test('rejects invalid capacity (0)', async () => {
    const res = await request(app)
      .post('/api/slots')
      .send({ date: '2099-12-01', start_time: '10:00', end_time: '11:00', capacity: 0 });
    expect(res.status).toBe(422);
  });

  test('rejects missing date', async () => {
    const res = await request(app)
      .post('/api/slots')
      .send({ start_time: '10:00', end_time: '11:00', capacity: 50 });
    expect(res.status).toBe(422);
  });

  test('rejects duplicate slot (same date + start_time)', async () => {
    await createTestSlot({ start_time: '09:00', end_time: '10:00' });
    const res = await request(app)
      .post('/api/slots')
      .send({ date: '2099-12-01', start_time: '09:00', end_time: '10:00', capacity: 50 });
    expect(res.status).toBe(500); // DB constraint violation → 500 with user-friendly message
    expect(res.body.success).toBe(false);
  });
});

// ══════════════════════════════════════════════════════════
describe('Visitor Registration', () => {
  let slotId;

  beforeAll(async () => {
    const slot = await createTestSlot({ start_time: '14:00', end_time: '15:00', capacity: 50 });
    slotId = slot.id;
  });

  afterAll(async () => {
    await pool.query("DELETE FROM bookings WHERE slot_id = $1", [slotId]);
    await pool.query("DELETE FROM visitors WHERE email LIKE '%@test.scienceexpress%'");
    await cleanupTestSlots();
  });

  test('registers a valid visitor and creates a booking', async () => {
    const res = await request(app)
      .post('/api/visitors')
      .send({
        full_name: 'Test User',
        email: 'testuser@test.scienceexpress',
        mobile: '9876543210',
        age_group: 'adult',
        city: 'Jaipur',
        slot_id: slotId,
        visitor_count: 2,
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.booking.status).toBe('confirmed');
    expect(res.body.data.booking.confirmation_code).toMatch(/^[A-Z2-9]{10}$/);
    expect(res.body.data.booking.booking_ref).toMatch(/^SE-\d{6}-[A-F0-9]{4}$/i);
    expect(res.body.data).not.toHaveProperty('visitor');
  });

  test('rejects missing full_name', async () => {
    const res = await request(app)
      .post('/api/visitors')
      .send({ email: 'a@test.scienceexpress', mobile: '9876543210', city: 'Jaipur', slot_id: slotId, visitor_count: 1 });
    expect(res.status).toBe(422);
  });

  test('rejects invalid email', async () => {
    const res = await request(app)
      .post('/api/visitors')
      .send({ full_name: 'X', email: 'not-an-email', mobile: '9876543210', city: 'Jaipur', slot_id: slotId, visitor_count: 1 });
    expect(res.status).toBe(422);
  });

  test('rejects invalid mobile (less than 10 digits)', async () => {
    const res = await request(app)
      .post('/api/visitors')
      .send({ full_name: 'X', email: 'b@test.scienceexpress', mobile: '12345', city: 'Jaipur', slot_id: slotId, visitor_count: 1 });
    expect(res.status).toBe(422);
  });

  test('rejects visitor_count of 0', async () => {
    const res = await request(app)
      .post('/api/visitors')
      .send({ full_name: 'X', email: 'c@test.scienceexpress', mobile: '9876543211', city: 'Jaipur', slot_id: slotId, visitor_count: 0 });
    expect(res.status).toBe(422);
  });
});

// ══════════════════════════════════════════════════════════
describe('Capacity Validation', () => {
  let slotId;

  beforeAll(async () => {
    const slot = await createTestSlot({ start_time: '15:00', end_time: '16:00', capacity: 5 });
    slotId = slot.id;
  });

  afterAll(async () => {
    await pool.query("DELETE FROM bookings WHERE slot_id = $1", [slotId]);
    await pool.query("DELETE FROM visitors WHERE email LIKE '%@cap.scienceexpress%'");
    await cleanupTestSlots();
  });

  test('accepts booking within capacity', async () => {
    const res = await request(app)
      .post('/api/visitors')
      .send({
        full_name: 'Cap Test 1', email: 'cap1@cap.scienceexpress',
        mobile: '9000000001', city: 'Jaipur', slot_id: slotId, visitor_count: 3,
      });
    expect(res.status).toBe(201);
  });

  test('accepts booking exactly at remaining capacity', async () => {
    // 3 already booked, 5 capacity → 2 remaining
    const res = await request(app)
      .post('/api/visitors')
      .send({
        full_name: 'Cap Test 2', email: 'cap2@cap.scienceexpress',
        mobile: '9000000002', city: 'Jaipur', slot_id: slotId, visitor_count: 2,
      });
    expect(res.status).toBe(201);
  });

  test('rejects booking exceeding capacity', async () => {
    // Slot is now full (5/5)
    const res = await request(app)
      .post('/api/visitors')
      .send({
        full_name: 'Cap Test 3', email: 'cap3@cap.scienceexpress',
        mobile: '9000000003', city: 'Jaipur', slot_id: slotId, visitor_count: 1,
      });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/remaining|capacity|full/i);
  });
});

// ══════════════════════════════════════════════════════════
describe('School Group Registration', () => {
  let slotId;

  beforeAll(async () => {
    const slot = await createTestSlot({ start_time: '11:00', end_time: '12:00', capacity: 60 });
    slotId = slot.id;
  });

  afterAll(async () => {
    await pool.query("DELETE FROM bookings WHERE slot_id = $1", [slotId]);
    await pool.query("DELETE FROM school_groups WHERE school_email LIKE '%@school.test%'");
    await cleanupTestSlots();
  });

  test('registers a valid school group', async () => {
    const res = await request(app)
      .post('/api/school-groups')
      .send({
        coordinator_name: 'Mr. Sharma', school_name: 'Test High School',
        school_email: 'coord@school.test', school_phone: '9876543210',
        city: 'Jaipur', student_count: 40, staff_count: 3, slot_id: slotId,
      });
    expect(res.status).toBe(201);
    expect(res.body.data.total_visitors).toBe(43);
    expect(res.body.data.booking.status).toBe('confirmed');
  });

  test('rejects school group with 0 students', async () => {
    const res = await request(app)
      .post('/api/school-groups')
      .send({
        coordinator_name: 'Mr. X', school_name: 'Test School',
        school_email: 'x@school.test', school_phone: '9876543210',
        city: 'Jaipur', student_count: 0, staff_count: 1, slot_id: slotId,
      });
    expect(res.status).toBe(422);
  });

  test('rejects school group missing school name', async () => {
    const res = await request(app)
      .post('/api/school-groups')
      .send({
        coordinator_name: 'Mr. Y',
        school_email: 'y@school.test', school_phone: '9876543210',
        city: 'Jaipur', student_count: 10, staff_count: 1, slot_id: slotId,
      });
    expect(res.status).toBe(422);
  });
});

// ══════════════════════════════════════════════════════════
describe('Booking Management', () => {
  let slotId;
  let bookingRef;
  let confirmationCode;
  let managementToken;

  beforeAll(async () => {
    const slot = await createTestSlot({ start_time: '13:00', end_time: '14:00', capacity: 20 });
    slotId = slot.id;

    const res = await request(app)
      .post('/api/visitors')
      .send({
        full_name: 'Booking Mgmt Test', email: 'mgmt@test.scienceexpress',
        mobile: '9123456789', city: 'Jaipur', slot_id: slotId, visitor_count: 2,
      });
    bookingRef = res.body.data.booking.booking_ref;
    confirmationCode = res.body.data.booking.confirmation_code;
    managementToken = tokenForBooking(res.body.data.booking);
  });

  afterAll(async () => {
    await pool.query("DELETE FROM bookings WHERE slot_id = $1", [slotId]);
    await pool.query("DELETE FROM visitors WHERE email = 'mgmt@test.scienceexpress'");
    await cleanupTestSlots();
  });

  test('looks up booking by reference', async () => {
    const res = await request(app).get(`/api/bookings/${bookingRef}`)
      .set('X-Booking-Management-Token', managementToken);
    expect(res.status).toBe(200);
    expect(res.body.data.booking_ref).toBe(bookingRef);
    expect(res.body.data.visitor_name).toBe('Booking Mgmt Test');
    expect(res.body.data.confirmation_code).toBe(confirmationCode);
    for (const privateField of [
      'visitor_email',
      'school_email',
      'visitor_id',
      'school_group_id',
      'slot_capacity',
      'slot_booked_count',
      'management_version',
      'id',
    ]) {
      expect(res.body.data).not.toHaveProperty(privateField);
    }
  });

  test('rejects an invalid booking reference even with a token', async () => {
    const res = await request(app).get('/api/bookings/INVALID-REF')
      .set('X-Booking-Management-Token', managementToken);
    expect(res.status).toBe(403);
  });

  test('retrieves ticket by confirmation code', async () => {
    const res = await request(app).get(`/api/tickets/${confirmationCode}`);
    expect(res.status).toBe(200);
    expect(res.body.data.confirmation_code).toBe(confirmationCode);
    expect(res.body.data.visitor_count).toBe(2);
  });

  test('cancels a booking and restores slot capacity', async () => {
    const slotBefore = await request(app).get(`/api/slots/${slotId}`);
    const bookedBefore = slotBefore.body.data.booked_count;

    const res = await request(app).patch(`/api/bookings/${bookingRef}/cancel`)
      .set('X-Booking-Management-Token', managementToken);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('cancelled');

    const slotAfter = await request(app).get(`/api/slots/${slotId}`);
    expect(slotAfter.body.data.booked_count).toBe(bookedBefore - 2);
  });

  test('cannot reuse a management link after cancellation', async () => {
    const res = await request(app).patch(`/api/bookings/${bookingRef}/cancel`)
      .set('X-Booking-Management-Token', managementToken);
    expect(res.status).toBe(403);
  });
});
