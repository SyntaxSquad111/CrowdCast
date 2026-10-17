'use strict';

const {
  isBookingManagementSecretConfigured,
  createBookingManagementToken,
  verifyBookingManagementToken,
  getManagementTokenExpiry,
} = require('../src/utils/bookingManagementToken');

const ORIGINAL_SECRET = process.env.BOOKING_MANAGEMENT_SECRET;
const SECRET = 'test-only-booking-management-secret-32-bytes-minimum';

beforeEach(() => {
  process.env.BOOKING_MANAGEMENT_SECRET = SECRET;
});

afterAll(() => {
  if (ORIGINAL_SECRET === undefined) delete process.env.BOOKING_MANAGEMENT_SECRET;
  else process.env.BOOKING_MANAGEMENT_SECRET = ORIGINAL_SECRET;
});

describe('booking management tokens', () => {
  const booking = {
    bookingId: 42,
    bookingRef: 'SE-261017-A1B2',
    expiresAt: 2_000_000_000,
    version: 3,
    notificationId: 345,
  };

  test('creates a valid token bound to a single booking and revision', () => {
    const token = createBookingManagementToken(booking);

    expect(verifyBookingManagementToken(token, booking)).toBe(true);
    expect(verifyBookingManagementToken(token, { ...booking, bookingId: 43 })).toBe(false);
    expect(verifyBookingManagementToken(token, { ...booking, bookingRef: 'SE-261017-C3D4' })).toBe(false);
    expect(verifyBookingManagementToken(token, { ...booking, version: 4 })).toBe(false);
  });

  test('rejects expired and modified tokens', () => {
    const token = createBookingManagementToken(booking);

    expect(verifyBookingManagementToken(token, { ...booking, nowSeconds: booking.expiresAt })).toBe(false);
    const modified = `${token.slice(0, -1)}${token.endsWith('A') ? 'B' : 'A'}`;
    expect(verifyBookingManagementToken(modified, booking)).toBe(false);
    expect(verifyBookingManagementToken('not-a-token', booking)).toBe(false);
  });

  test('retries for the same notification produce a stable token', () => {
    expect(createBookingManagementToken(booking)).toBe(createBookingManagementToken(booking));
    expect(createBookingManagementToken({ ...booking, notificationId: 346 })).not.toBe(createBookingManagementToken(booking));
  });

  test('requires a strong server secret', () => {
    process.env.BOOKING_MANAGEMENT_SECRET = 'too-short';

    expect(isBookingManagementSecretConfigured()).toBe(false);
    expect(() => createBookingManagementToken(booking)).toThrow(/at least 32 bytes/i);
    expect(verifyBookingManagementToken('anything', booking)).toBe(false);
  });

  test('expires links 30 days after the scheduled visit ends', () => {
    const now = 1_800_000_000;
    const expiry = getManagementTokenExpiry('2027-01-01', '12:30:00', now);

    expect(expiry).toBe(Math.floor(Date.parse('2027-01-01T12:30:00Z') / 1000) + (30 * 24 * 60 * 60));
    expect(getManagementTokenExpiry('invalid-date', '12:30:00', now)).toBe(null);
    expect(getManagementTokenExpiry('2020-01-01', '12:30:00', now)).toBe(null);
  });
});
