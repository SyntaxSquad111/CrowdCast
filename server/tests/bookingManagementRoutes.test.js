'use strict';

jest.mock('../src/services/bookingService', () => ({
  getBookingByRef: jest.fn(),
  requestManagementLink: jest.fn(),
  cancelBooking: jest.fn(),
  rescheduleBooking: jest.fn(),
}));

const request = require('supertest');
const app = require('../server');
const bookingService = require('../src/services/bookingService');

const ORIGINAL_SECRET = process.env.BOOKING_MANAGEMENT_SECRET;
const SECRET = 'test-only-booking-management-secret-32-bytes-minimum';

beforeEach(() => {
  process.env.BOOKING_MANAGEMENT_SECRET = SECRET;
  jest.clearAllMocks();
  bookingService.requestManagementLink.mockResolvedValue({ queued: true });
});

afterAll(() => {
  if (ORIGINAL_SECRET === undefined) delete process.env.BOOKING_MANAGEMENT_SECRET;
  else process.env.BOOKING_MANAGEMENT_SECRET = ORIGINAL_SECRET;
});

describe('Public booking management link request', () => {
  test('uses the same response whether the reference is eligible or not', async () => {
    bookingService.requestManagementLink.mockResolvedValueOnce({ queued: true });
    const existing = await request(app)
      .post('/api/bookings/SE-261017-A1B2/management-link');

    bookingService.requestManagementLink.mockResolvedValueOnce({ queued: false });
    const missing = await request(app)
      .post('/api/bookings/SE-261017-C3D4/management-link');

    expect(existing.status).toBe(202);
    expect(missing.status).toBe(202);
    expect(existing.body.message).toBe(missing.body.message);
    expect(existing.body.message).toMatch(/if an eligible booking exists/i);
    expect(bookingService.requestManagementLink).toHaveBeenCalledTimes(2);
  });

  test('allows CORS preflight for the custom management-token header', async () => {
    const response = await request(app)
      .options('/api/bookings/SE-261017-A1B2')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'GET')
      .set('Access-Control-Request-Headers', 'x-booking-management-token');

    expect(response.status).toBe(204);
    expect(response.headers['access-control-allow-headers']).toMatch(/x-booking-management-token/i);
  });

  test('does not expose booking data when a reference is supplied without a token', async () => {
    const response = await request(app).get('/api/bookings/SE-261017-A1B2');

    expect(response.status).toBe(401);
    expect(response.body.message).toMatch(/secure booking management link/i);
    expect(bookingService.getBookingByRef).not.toHaveBeenCalled();
  });

  test('does not allow reference-only cancellation', async () => {
    const response = await request(app).patch('/api/bookings/SE-261017-A1B2/cancel');

    expect(response.status).toBe(401);
    expect(bookingService.cancelBooking).not.toHaveBeenCalled();
  });

  test('fails closed when the signing secret is missing or weak', async () => {
    process.env.BOOKING_MANAGEMENT_SECRET = 'too-short';

    const response = await request(app)
      .post('/api/bookings/SE-261017-A1B2/management-link');

    expect(response.status).toBe(503);
    expect(bookingService.requestManagementLink).not.toHaveBeenCalled();
  });
});
