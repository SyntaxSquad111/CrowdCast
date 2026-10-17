-- Invalidate previously issued visitor-management links whenever the booking changes.
ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS management_version INTEGER NOT NULL DEFAULT 1;

ALTER TABLE bookings
  ADD CONSTRAINT bookings_management_version_positive CHECK (management_version >= 1);

-- Allow visitors to request a new secure management link for existing bookings.
ALTER TABLE notifications
  DROP CONSTRAINT IF EXISTS notifications_event_type_check;

ALTER TABLE notifications
  ADD CONSTRAINT notifications_event_type_check
  CHECK (event_type IN (
    'booking_confirmed',
    'booking_cancelled',
    'booking_rescheduled',
    'booking_management_link'
  ));
