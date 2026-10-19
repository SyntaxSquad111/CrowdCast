'use strict';

jest.mock('../src/utils/codeGenerator', () => {
  let sequence = 0;
  return {
    generateBookingRef: () => `SE-991211-${(sequence++).toString(16).padStart(4, '0')}`,
    generateConfirmationCode: () => `CONCURRENCY${String(sequence).padStart(4, '0')}`,
  };
});

const { pool } = require('../src/db/pool');
const bookingService = require('../src/services/bookingService');

jest.setTimeout(60000);

const TEST_DATE = '2099-12-11';
const EMAIL_PREFIX = 'crowdcast-seat-race-';
const START_TIME = (() => {
  const second = Math.floor(Math.random() * (23 * 60 * 60));
  const hour = Math.floor(second / 3600);
  const minute = Math.floor((second % 3600) / 60);
  const remainder = second % 60;
  return [hour, minute, remainder].map((value) => String(value).padStart(2, '0')).join(':');
})();
const END_TIME = (() => {
  const [hour, minute, second] = START_TIME.split(':').map(Number);
  let total = hour * 3600 + minute * 60 + second + 60;
  if (total >= 24 * 3600) total = 24 * 3600 - 1;
  return [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60]
    .map((value) => String(value).padStart(2, '0')).join(':');
})();

let slotId;
let visitorIds = [];

async function cleanup() {
  if (slotId) {
    await pool.query('DELETE FROM notifications WHERE booking_id IN (SELECT id FROM bookings WHERE slot_id = $1)', [slotId]);
    await pool.query('DELETE FROM visit_events WHERE booking_id IN (SELECT id FROM bookings WHERE slot_id = $1)', [slotId]);
    await pool.query('DELETE FROM bookings WHERE slot_id = $1', [slotId]);
    await pool.query('DELETE FROM slots WHERE id = $1', [slotId]);
    slotId = null;
  }
  await pool.query('DELETE FROM visitors WHERE email LIKE $1', [`${EMAIL_PREFIX}%@test.invalid`]);
}

beforeAll(async () => {
  await cleanup();

  const slot = await pool.query(
    `INSERT INTO slots (date, start_time, end_time, capacity, booked_count, status)
     VALUES ($1, $2, $3, 120, 0, 'available')
     RETURNING id`,
    [TEST_DATE, START_TIME, END_TIME]
  );
  slotId = slot.rows[0].id;

  const visitorResults = await Promise.all(
    Array.from({ length: 101 }, (_, index) => pool.query(
      `INSERT INTO visitors (full_name, email, mobile, age_group, city)
       VALUES ($1, $2, '9000000000', 'adult', 'Jaipur')
       RETURNING id`,
      [`Seat race visitor ${index}`, `${EMAIL_PREFIX}${index}@test.invalid`]
    ))
  );
  visitorIds = visitorResults.map((result) => result.rows[0].id);

  // Establish the required precondition: 100 seats already reserved, 20 left.
  await bookingService.createBooking({
    slot_id: slotId,
    visitor_count: 100,
    booking_type: 'individual',
    visitor_id: visitorIds[0],
    school_group_id: null,
  });
});

afterAll(async () => {
  try {
    await cleanup();
  } finally {
    await pool.end();
  }
});

test('100 simultaneous one-seat bookings allocate only the 20 remaining seats', async () => {
  const attempts = visitorIds.slice(1).map((visitorId) => bookingService.createBooking({
    slot_id: slotId,
    visitor_count: 1,
    booking_type: 'individual',
    visitor_id: visitorId,
    school_group_id: null,
  }));

  const results = await Promise.allSettled(attempts);
  const accepted = results.filter((result) => result.status === 'fulfilled');
  const rejected = results.filter((result) => result.status === 'rejected');

  expect(accepted).toHaveLength(20);
  expect(rejected).toHaveLength(80);
  expect(rejected.every((result) => result.reason?.statusCode === 409)).toBe(true);

  const [slotResult, bookingResult] = await Promise.all([
    pool.query('SELECT capacity, booked_count, status FROM slots WHERE id = $1', [slotId]),
    pool.query(
      `SELECT COUNT(*)::INTEGER AS booking_count,
              COALESCE(SUM(visitor_count), 0)::INTEGER AS reserved_visitors
         FROM bookings
        WHERE slot_id = $1 AND status <> 'cancelled'`,
      [slotId]
    ),
  ]);

  expect(slotResult.rows[0].capacity).toBe(120);
  expect(slotResult.rows[0].booked_count).toBe(120);
  expect(slotResult.rows[0].status).toBe('full');
  expect(bookingResult.rows[0].booking_count).toBe(21);
  expect(bookingResult.rows[0].reserved_visitors).toBe(120);
  expect(Number(slotResult.rows[0].booked_count)).toBe(bookingResult.rows[0].reserved_visitors);
});
