'use strict';

const crypto = require('crypto');

/**
 * Generate a booking reference in the format:  SE-YYMMDD-XXXX
 * e.g. SE-250825-A3F7
 * The date portion provides traceability; XXXX is random hex.
 */
function generateBookingRef() {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `SE-${yy}${mm}${dd}-${rand}`;
}

/**
 * Generate a confirmation code for the ticket/QR.
 * 10-character uppercase alphanumeric, cryptographically random.
 * Used as the QR payload identifier for future Entry Verification.
 */
function generateConfirmationCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // unambiguous chars (no O/0/I/1)
  const bytes = crypto.randomBytes(10);
  return Array.from(bytes)
    .map((b) => chars[b % chars.length])
    .join('');
}

module.exports = { generateBookingRef, generateConfirmationCode };
