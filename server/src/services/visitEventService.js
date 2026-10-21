'use strict';

const db = require('../db/pool');

const EVENT_SELECT = `
  SELECT
    e.id,
    e.booking_id,
    e.event_type,
    e.visitor_count,
    e.source,
    e.scanned_at,
    b.booking_ref,
    b.booking_type,
    b.slot_id,
    s.date AS slot_date,
    s.start_time AS slot_start_time,
    s.end_time AS slot_end_time
  FROM visit_events e
  JOIN bookings b ON b.id = e.booking_id
  JOIN slots s ON s.id = b.slot_id
`;

async function recordEvent({ booking_ref, event_type, source = 'staff' }) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const bookingResult = await client.query(
      `SELECT b.id, b.booking_ref, b.slot_id, b.visitor_count, b.status,
              s.date, s.start_time, s.end_time
       FROM bookings b
       JOIN slots s ON s.id = b.slot_id
       WHERE b.booking_ref = $1
       FOR UPDATE`,
      [String(booking_ref).trim().toUpperCase()]
    );

    if (!bookingResult.rows.length) {
      const err = new Error('Booking not found.');
      err.statusCode = 404;
      throw err;
    }

    const booking = bookingResult.rows[0];

    if (['cancelled', 'completed'].includes(booking.status)) {
      const err = new Error(`Cannot record a ${event_type} for a ${booking.status} booking.`);
      err.statusCode = 409;
      throw err;
    }

    const existing = await client.query(
      `SELECT event_type FROM visit_events WHERE booking_id = $1 ORDER BY scanned_at DESC LIMIT 1`,
      [booking.id]
    );
    const lastEvent = existing.rows[0]?.event_type || null;

    if (event_type === 'entry' && lastEvent === 'entry') {
      const err = new Error('This booking is already checked in.');
      err.statusCode = 409;
      throw err;
    }

    if (event_type === 'exit' && lastEvent !== 'entry') {
      const err = new Error('A booking must be checked in before it can be checked out.');
      err.statusCode = 409;
      throw err;
    }

    const result = await client.query(
      `INSERT INTO visit_events (booking_id, event_type, visitor_count, source)
       VALUES ($1, $2, $3, $4)
       RETURNING id, booking_id, event_type, visitor_count, source, scanned_at`,
      [booking.id, event_type, booking.visitor_count, source]
    );

    // A successful exit completes the visit and invalidates any outstanding
    // booking-management links in the same transaction as the exit event.
    if (event_type === 'exit') {
      await client.query(
        "UPDATE bookings SET status = 'completed', management_version = management_version + 1 WHERE id = $1",
        [booking.id]
      );
    }

    await client.query('COMMIT');
    return { ...result.rows[0], booking_ref: booking.booking_ref };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getBookingVisitStatus(booking_ref) {
  const { rows } = await db.query(
    EVENT_SELECT + ' WHERE b.booking_ref = $1 ORDER BY e.scanned_at DESC',
    [String(booking_ref).trim().toUpperCase()]
  );
  return rows;
}

async function getLiveCrowd({ date } = {}) {
  const params = [];
  const dateCondition = date
    ? `AND s.date = $${params.push(date)}`
    : 'AND s.date = CURRENT_DATE AND e.scanned_at::date = CURRENT_DATE';

  const { rows } = await db.query(
    `WITH latest AS (
       SELECT DISTINCT ON (e.booking_id)
         e.booking_id, e.event_type, e.visitor_count, e.scanned_at,
         b.booking_ref, b.booking_type, b.slot_id,
         s.date, s.start_time, s.end_time, s.capacity
       FROM visit_events e
       JOIN bookings b ON b.id = e.booking_id
       JOIN slots s ON s.id = b.slot_id
       WHERE b.status NOT IN ('cancelled') ${dateCondition}
       ORDER BY e.booking_id, e.scanned_at DESC, e.id DESC
     )
     SELECT
       COALESCE(SUM(CASE WHEN event_type = 'entry' THEN visitor_count ELSE 0 END), 0)::INTEGER AS current_crowd,
       COUNT(*) FILTER (WHERE event_type = 'entry')::INTEGER AS active_bookings,
       COUNT(*) FILTER (WHERE event_type = 'exit')::INTEGER AS exited_bookings,
       COALESCE(SUM(CASE WHEN event_type = 'entry' THEN visitor_count ELSE 0 END), 0)::INTEGER AS active_visitors
     FROM latest`,
    params
  );

  const summary = rows[0];

  const slotParams = date ? [date] : [];
  const slotDateCondition = date ? 'WHERE s.date = $1' : 'WHERE s.date = CURRENT_DATE';
  const scanDateCondition = date ? '' : 'AND e.scanned_at::date = CURRENT_DATE';
  const slotRows = await db.query(
    `SELECT s.id, s.date, s.start_time, s.end_time, s.capacity,
            COALESCE(SUM(CASE WHEN latest.event_type = 'entry' THEN latest.visitor_count ELSE 0 END), 0)::INTEGER AS live_count
     FROM slots s
     LEFT JOIN (
       SELECT DISTINCT ON (e.booking_id)
         e.booking_id, e.event_type, e.visitor_count, b.slot_id
       FROM visit_events e
       JOIN bookings b ON b.id = e.booking_id
       WHERE b.status != 'cancelled' ${scanDateCondition}
       ORDER BY e.booking_id, e.scanned_at DESC, e.id DESC
     ) latest ON latest.slot_id = s.id
     ${slotDateCondition}
     GROUP BY s.id
     ORDER BY s.date, s.start_time`,
    slotParams
  );

  return {
    current_crowd: Number(summary.current_crowd),
    active_bookings: Number(summary.active_bookings),
    exited_bookings: Number(summary.exited_bookings),
    active_visitors: Number(summary.active_visitors),
    slots: slotRows.rows.map((row) => ({
      ...row,
      live_count: Number(row.live_count),
      occupancy_percent: row.capacity ? Math.round((Number(row.live_count) / row.capacity) * 100) : 0,
    })),
  };
}

module.exports = { recordEvent, getBookingVisitStatus, getLiveCrowd };
