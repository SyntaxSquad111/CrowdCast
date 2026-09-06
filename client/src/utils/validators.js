// ── Client-side validation helpers ───────────────────────────

export const INDIA_MOBILE_RE = /^[6-9]\d{9}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email) {
  if (!email) return 'Email is required.';
  if (!EMAIL_RE.test(email)) return 'Enter a valid email address.';
  return null;
}

export function validateMobile(mobile) {
  if (!mobile) return 'Mobile number is required.';
  const cleaned = mobile.replace(/\s/g, '');
  if (!INDIA_MOBILE_RE.test(cleaned)) return 'Enter a valid 10-digit mobile number (starting with 6-9).';
  return null;
}

export function validateRequired(value, label) {
  if (!value || String(value).trim() === '') return `${label} is required.`;
  return null;
}

export function validatePositiveInt(value, label, max = null) {
  const n = parseInt(value, 10);
  if (isNaN(n) || n < 1) return `${label} must be at least 1.`;
  if (max && n > max) return `${label} cannot exceed ${max}.`;
  return null;
}

export function validateDate(dateStr, label = 'Visit date') {
  if (!dateStr) return `${label} is required.`;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const selected = new Date(dateStr + 'T00:00:00');
  if (isNaN(selected.getTime())) return `${label} is not a valid date.`;
  if (selected < today) return `${label} cannot be in the past.`;
  return null;
}

/**
 * Run a map of validators and return an errors object.
 * @param {Object} rules - { fieldName: () => errorString | null }
 * @returns {Object} errors - { fieldName: errorString }
 */
export function runValidations(rules) {
  const errors = {};
  for (const [field, validator] of Object.entries(rules)) {
    const err = validator();
    if (err) errors[field] = err;
  }
  return errors;
}
