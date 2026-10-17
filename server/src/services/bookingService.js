'use strict';

const db = require('../db/pool');
const { generateBookingRef, generateConfirmationCode } = require('../utils/codeGenerator');
const { refreshSlotStatus } = require('./slotService');
const { queueBookingNotification } = require('./notificationService');
const { getManagementTokenExpiry } = require('../utils/bookingManagementToken');

/**
 * Full booking row with slot + visitor/school details joined.
 */
const BOOKING_SELECT = `
  SELECT
    b.id,
    b.booking_ref,
    b.booking_type,
    b.visitor_id,
    b.school_group_id,
    b.slot_id,
    b.visitor_count,
    b.status,
    b.confirmation_code,
    b.booked_at,
    b.updated_at,
    s.date          AS slot_date,
    s.start_time    AS slot_start_time,
    s.end_time      AS slot_end_time,
    s.capacity      AS slot_capacity,
    s.booked_count  AS slot_booked_count,
    v.full_name     AS visitor_name,
    v.email         AS visitor_email,
    sg.coordinator_name AS school_coordinator,
    sg.school_name,
    sg.school_email
  FROM bookings b
  JOIN slots s ON s.id = b.slot_id
  LEFT JOIN visitors v ON v.id = b.visitor_id
  LEFT JOIN school_groups sg ON sg.id = b.school_group_id
`;

/**
 * Create a booking within a transaction.
 * Uses SELECT FOR UPDATE on the slot row to prevent concurrent overbooking.
 *
 * @param {object} data
 * @param {number} data.slot_id
 * @param {number} data.visitor_count
 * @param {'individual'|'school'} data.booking_type
 * @param {number|null} data.visitor_id
 * @param {number|null} data.school_group_id
 *
 * @throws {Error} with .statusCode = 409 if capacity exceeded
 * @throws {Error} with .statusCode = 404 if slot not found
 * @throws {Error} with .statusCode = 409 if slot is closed
 */
async function createBooking({ slot_id, visitor_count, booking_type, visitor_id, school_group_id }) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    // Lock the slot row for this transaction
    const slotResult = await client.query(
      'SELECT id, capacity, booked_count, status FROM slots WHERE id = $1 FOR UPDATE',
      [slot_id]
    );

    if (!slotResult.rows.length) {
      const err = new Error('Slot not found.');
      err.statusCode = 404;
      throw err;
    }

    const slot = slotResult.rows[0];

    if (slot.status === 'closed') {
      const err = new Error('This slot is closed and not accepting bookings.');
      err.statusCode = 409;
      throw err;
    }

    const remaining = slot.capacity - slot.booked_count;
    if (visitor_count > remaining) {
      const err = new Error(
        `This slot only has ${remaining} seat(s) remaining. ` +
        `Your group of ${visitor_count} cannot be accommodated. ` +
        `Please select a different slot or reduce your visitor count.`
      );
      err.statusCode = 409;
      throw err;
    }

    const booking_ref = generateBookingRef();
    const confirmation_code = generateConfirmationCode();

    // Insert booking
    const bookingResult = await client.query(
      `INSERT INTO bookings
         (booking_ref, booking_type, visitor_id, school_group_id, slot_id, visitor_count, status, confirmation_code)
       VALUES ($1, $2, $3, $4, $5, $6, 'confirmed', $7)
       RETURNING *`,
      [booking_ref, booking_type, visitor_id || null, school_group_id || null, slot_id, visitor_count, confirmation_code]
    );

    // Increment booked_count on slot
    await client.query(
      'UPDATE slots SET booked_count = booked_count + $1 WHERE id = $2',
      [visitor_count, slot_id]
    );

    // Recompute and persist slot status
    await refreshSlotStatus(client, slot_id);
    await queueBookingNotification(client, bookingResult.rows[0].id, 'booking_confirmed');

    await client.query('COMMIT');
    return bookingResult.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Look up a booking by its booking_ref.
 */
async function getBookingByRef(booking_ref) {
  const { rows } = await db.query(
    BOOKING_SELECT + ' WHERE b.booking_ref = $1',
    [booking_ref.toUpperCase()]
  );
  return rows[0] || null;
}

/**
 * Look up a booking by its confirmation_code (used by QR scan).
 */
async function getBookingByConfirmationCode(code) {
  const { rows } = await db.query(
    BOOKING_SELECT + ' WHERE b.confirmation_code = $1',
    [code.toUpperCase()]
  );
  return rows[0] || null;
}

/**
 * Cancel a booking.
 * Restores the slot's booked_count and recalculates status.
 */
async function cancelBooking(booking_ref, expectedManagementVersion) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const bookingResult = await client.query(
      `SELECT id, slot_id, visitor_count, status, management_version FROM bookings WHERE booking_ref = $1 FOR UPDATE`,
      [booking_ref.toUpperCase()]
    );

    if (!bookingResult.rows.length) {
      const err = new Error('Booking not found.');
      err.statusCode = 404;
      throw err;
    }

    const booking = bookingResult.rows[0];

    // Revalidate under the row lock so concurrent requests cannot reuse a token
    // that another cancellation/reschedule has already invalidated.
    if (!Number.isInteger(Number(expectedManagementVersion)) ||
        Number(booking.management_version) !== Number(expectedManagementVersion)) {
      const err = new Error('This booking link is invalid or expired. Open the latest management link in your email.');
      err.statusCode = 403;
      throw err;
    }

    if (booking.status === 'cancelled') {
      const err = new Error('This booking is already cancelled.');
      err.statusCode = 409;
      throw err;
    }

    if (booking.status === 'completed') {
      const err = new Error('Completed bookings cannot be cancelled.');
      err.statusCode = 409;
      throw err;
    }

    // Update booking status
    const updated = await client.query(
      `UPDATE bookings SET status = 'cancelled', management_version = management_version + 1 WHERE id = $1 RETURNING *`,
      [booking.id]
    );

    // Restore slot capacity
    await client.query(
      'UPDATE slots SET booked_count = GREATEST(0, booked_count - $1) WHERE id = $2',
      [booking.visitor_count, booking.slot_id]
    );

    await refreshSlotStatus(client, booking.slot_id);
    await queueBookingNotification(client, booking.id, 'booking_cancelled');
    await client.query('COMMIT');
    return updated.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Reschedule a booking to a different slot.
 * Validates capacity on the new slot, updates old slot count.
 */
async function rescheduleBooking(booking_ref, new_slot_id, expectedManagementVersion) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    // Lock the booking
    const bookingResult = await client.query(
      `SELECT id, slot_id, visitor_count, status, management_version FROM bookings WHERE booking_ref = $1 FOR UPDATE`,
      [booking_ref.toUpperCase()]
    );

    if (!bookingResult.rows.length) {
      const err = new Error('Booking not found.');
      err.statusCode = 404;
      throw err;
    }

    const booking = bookingResult.rows[0];

    // A concurrent mutation increments the version. Do not let a request that
    // passed middleware just before that mutation reuse its stale token.
    if (!Number.isInteger(Number(expectedManagementVersion)) ||
        Number(booking.management_version) !== Number(expectedManagementVersion)) {
      const err = new Error('This booking link is invalid or expired. Open the latest management link in your email.');
      err.statusCode = 403;
      throw err;
    }

    if (['cancelled', 'completed'].includes(booking.status)) {
      const err = new Error(`Cannot reschedule a booking with status: ${booking.status}.`);
      err.statusCode = 409;
      throw err;
    }

    if (booking.slot_id === parseInt(new_slot_id, 10)) {
      const err = new Error('The new slot must be different from the current slot.');
      err.statusCode = 400;
      throw err;
    }

    // Lock the new slot
    const newSlotResult = await client.query(
      'SELECT id, capacity, booked_count, status FROM slots WHERE id = $1 FOR UPDATE',
      [new_slot_id]
    );

    if (!newSlotResult.rows.length) {
      const err = new Error('Target slot not found.');
      err.statusCode = 404;
      throw err;
    }

    const newSlot = newSlotResult.rows[0];

    if (newSlot.status === 'closed') {
      const err = new Error('The target slot is closed.');
      err.statusCode = 409;
      throw err;
    }

    const remaining = newSlot.capacity - newSlot.booked_count;
    if (booking.visitor_count > remaining) {
      const err = new Error(
        `The target slot only has ${remaining} seat(s) remaining, ` +
        `but your booking requires ${booking.visitor_count}. ` +
        `Please choose a different slot.`
      );
      err.statusCode = 409;
      throw err;
    }

    const oldSlotId = booking.slot_id;

    // Update booking
    const updated = await client.query(
      `UPDATE bookings SET slot_id = $1, status = 'rescheduled', management_version = management_version + 1 WHERE id = $2 RETURNING *`,
      [new_slot_id, booking.id]
    );

    // Restore old slot capacity
    await client.query(
      'UPDATE slots SET booked_count = GREATEST(0, booked_count - $1) WHERE id = $2',
      [booking.visitor_count, oldSlotId]
    );

    // Increase new slot count
    await client.query(
      'UPDATE slots SET booked_count = booked_count + $1 WHERE id = $2',
      [booking.visitor_count, new_slot_id]
    );

    // Refresh statuses for both slots
    await refreshSlotStatus(client, oldSlotId);
    await refreshSlotStatus(client, new_slot_id);
    await queueBookingNotification(client, booking.id, 'booking_rescheduled');

    await client.query('COMMIT');
    return updated.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Queue a secure management link for an eligible booking. The API intentionally
 * returns the same response whether or not the reference exists.
 */
async function requestManagementLink(booking_ref) {
  const client = await db.getClient();

  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `SELECT b.id, b.status, s.date AS slot_date, s.end_time AS slot_end_time
         FROM bookings b
         JOIN slots s ON s.id = b.slot_id
        WHERE b.booking_ref = $1
        FOR UPDATE OF b`,
      [String(booking_ref).trim().toUpperCase()]
    );

    if (!rows.length) {
      await client.query('COMMIT');
      return { queued: false };
    }

    const booking = rows[0];
    const expiresAt = getManagementTokenExpiry(booking.slot_date, booking.slot_end_time);

    if (['cancelled', 'completed'].includes(booking.status) || expiresAt === null) {
      await client.query('COMMIT');
      return { queued: false };
    }

    const queued = await queueBookingNotification(client, rows[0].id, 'booking_management_link');
    await client.query('COMMIT');
    return { queued: Boolean(queued.queued), duplicate: Boolean(queued.duplicate) };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  createBooking,
  getBookingByRef,
  getBookingByConfirmationCode,
  cancelBooking,
  rescheduleBooking,

  requestManagementLink,
};
