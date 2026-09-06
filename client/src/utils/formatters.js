// ── Formatting utilities ─────────────────────────────────────

/**
 * Format a Date or date string to "Monday, 25 August 2026"
 */
export function formatDate(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr + 'T00:00:00'); // ensure local time
  return d.toLocaleDateString('en-IN', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

/**
 * Format a time string "HH:MM:SS" to "10:00 AM"
 */
export function formatTime(timeStr) {
  if (!timeStr) return '—';
  const [hours, minutes] = timeStr.split(':').map(Number);
  const period = hours >= 12 ? 'PM' : 'AM';
  const h12 = hours % 12 || 12;
  return `${h12}:${String(minutes).padStart(2, '0')} ${period}`;
}

/**
 * Format a slot as "10:00 AM – 11:00 AM"
 */
export function formatSlotTime(startTime, endTime) {
  return `${formatTime(startTime)} – ${formatTime(endTime)}`;
}

/**
 * Get today's date as YYYY-MM-DD string (local time)
 */
export function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Get minimum date string for date pickers (today)
 */
export function minDateString() {
  return todayString();
}

/**
 * Convert booking_type to display label
 */
export function bookingTypeLabel(type) {
  return type === 'school' ? 'School Group' : 'Individual';
}

/**
 * Map slot status to a human-readable label
 */
export function slotStatusLabel(status) {
  const map = {
    available: 'Available',
    almost_full: 'Almost Full',
    full: 'Full',
    closed: 'Closed',
  };
  return map[status] || status;
}
