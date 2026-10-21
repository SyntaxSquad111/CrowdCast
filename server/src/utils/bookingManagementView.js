'use strict';

const BOOKING_MANAGEMENT_FIELDS = [
  'booking_ref',
  'booking_type',
  'slot_id',
  'visitor_count',
  'status',
  'confirmation_code',
  'slot_date',
  'slot_start_time',
  'slot_end_time',
  'visitor_name',
  'school_coordinator',
  'school_name',
];

const BOOKING_MUTATION_FIELDS = [
  'booking_ref',
  'slot_id',
  'visitor_count',
  'status',
];

function pickDefinedFields(source, fields) {
  const result = {};
  for (const field of fields) {
    if (source[field] !== undefined) result[field] = source[field];
  }
  return result;
}

/**
 * Whitelist the minimum data required by the secure booking-management UI.
 * Contact details and internal database identifiers are deliberately omitted.
 */
function toBookingManagementView(booking) {
  return pickDefinedFields(booking, BOOKING_MANAGEMENT_FIELDS);
}

/**
 * Mutation responses are smaller: the UI only needs the new status and slot.
 * Do not return confirmation codes, internal owner IDs, or management versions.
 */
function toBookingMutationView(booking) {
  return pickDefinedFields(booking, BOOKING_MUTATION_FIELDS);
}

module.exports = { toBookingManagementView, toBookingMutationView };
