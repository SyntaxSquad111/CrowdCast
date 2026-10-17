'use strict';

const crypto = require('crypto');

const TOKEN_TTL_AFTER_VISIT_SECONDS = 30 * 24 * 60 * 60;
const TOKEN_PATTERN = /^(\d{10})\.(\d{1,10})\.(\d{1,20})\.([A-Za-z0-9_-]{43})$/;

function getSecret() {
  return process.env.BOOKING_MANAGEMENT_SECRET;
}

function isBookingManagementSecretConfigured() {
  const secret = getSecret();
  return typeof secret === 'string' && Buffer.byteLength(secret, 'utf8') >= 32;
}

function normalizeBookingRef(bookingRef) {
  return String(bookingRef || '').trim().toUpperCase();
}

function createSignature({ bookingId, bookingRef, expiresAt, version, notificationId }, secret) {
  const payload = [
    Number(bookingId),
    normalizeBookingRef(bookingRef),
    Number(expiresAt),
    Number(version),
    String(notificationId),
  ].join(':');

  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

/**
 * Creates a stateless bearer token for one booking version and one email.
 * The notification ID makes retries deterministic while allowing separate
 * booking emails to carry separate signed tokens. Raw tokens are never stored.
 */
function createBookingManagementToken({ bookingId, bookingRef, expiresAt, version, notificationId }) {
  const secret = getSecret();
  if (!isBookingManagementSecretConfigured()) {
    throw new Error('BOOKING_MANAGEMENT_SECRET must contain at least 32 bytes.');
  }

  const id = Number(bookingId);
  const expiry = Number(expiresAt);
  const revision = Number(version);
  const notification = String(notificationId);
  const ref = normalizeBookingRef(bookingRef);

  if (!Number.isSafeInteger(id) || id < 1 || !ref ||
      !Number.isSafeInteger(expiry) || !Number.isSafeInteger(revision) || revision < 1 ||
      !/^\d{1,20}$/.test(notification)) {
    throw new TypeError('Valid booking, expiry, version, and notification identifiers are required.');
  }

  const signature = createSignature({
    bookingId: id, bookingRef: ref, expiresAt: expiry, version: revision, notificationId: notification,
  }, secret);

  return `${expiry}.${revision}.${notification}.${signature}`;
}

function verifyBookingManagementToken(token, {
  bookingId,
  bookingRef,
  version,
  nowSeconds = Math.floor(Date.now() / 1000),
} = {}) {
  const secret = getSecret();
  if (!isBookingManagementSecretConfigured() || typeof token !== 'string') return false;

  const match = TOKEN_PATTERN.exec(token);
  if (!match) return false;

  const expiresAt = Number(match[1]);
  const tokenVersion = Number(match[2]);
  const notificationId = match[3];
  const id = Number(bookingId);
  const currentVersion = Number(version);
  const ref = normalizeBookingRef(bookingRef);

  if (!Number.isSafeInteger(expiresAt) || expiresAt <= nowSeconds ||
      !Number.isSafeInteger(id) || id < 1 || !Number.isSafeInteger(currentVersion) ||
      currentVersion < 1 || tokenVersion !== currentVersion || !ref) {
    return false;
  }

  const expected = createSignature({
    bookingId: id,
    bookingRef: ref,
    expiresAt,
    version: tokenVersion,
    notificationId,
  }, secret);
  const providedBuffer = Buffer.from(match[4], 'utf8');
  const expectedBuffer = Buffer.from(expected, 'utf8');
  if (providedBuffer.length !== expectedBuffer.length) return false;

  return crypto.timingSafeEqual(providedBuffer, expectedBuffer);
}

function getManagementTokenExpiry(slotDate, slotEndTime, nowSeconds = Math.floor(Date.now() / 1000)) {
  const date = String(slotDate || '').slice(0, 10);
  const time = String(slotEndTime || '').slice(0, 8);
  const visitEndMs = Date.parse(`${date}T${time}Z`);
  if (!date || !time || !Number.isFinite(visitEndMs)) return null;

  const expiresAt = Math.floor(visitEndMs / 1000) + TOKEN_TTL_AFTER_VISIT_SECONDS;
  return expiresAt > nowSeconds ? expiresAt : null;
}

module.exports = {
  TOKEN_TTL_AFTER_VISIT_SECONDS,
  isBookingManagementSecretConfigured,
  createBookingManagementToken,
  verifyBookingManagementToken,
  getManagementTokenExpiry,
};
