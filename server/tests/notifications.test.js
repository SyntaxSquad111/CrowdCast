'use strict';

jest.mock('../src/middleware/auth', () => ({
  requireStaffAccess: (req, res, next) => next(),
  requireAdminAccess: (req, res, next) => next(),
  requireClerkAuth: (req, res, next) => next(),
}));

jest.mock('../src/services/notificationService', () => ({
  listNotifications: jest.fn(),
  getNotificationStats: jest.fn(),
}));

const request = require('supertest');
const app = require('../server');
const notificationService = require('../src/services/notificationService');

describe('Notifications API', () => {
  beforeEach(() => jest.clearAllMocks());

  test('lists queued notifications', async () => {
    notificationService.listNotifications.mockResolvedValue([
      { id: 1, booking_ref: 'SE-261006-ABCD', event_type: 'booking_confirmed', status: 'queued' },
    ]);

    const res = await request(app).get('/api/notifications?status=queued&limit=20');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveLength(1);
    expect(notificationService.listNotifications).toHaveBeenCalledWith(expect.anything(), {
      status: 'queued',
      limit: '20',
    });
  });

  test('returns notification stats', async () => {
    notificationService.getNotificationStats.mockResolvedValue({
      total: 5, queued: 2, sent: 2, failed: 1,
    });

    const res = await request(app).get('/api/notifications/stats');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.failed).toBe(1);
  });

  test('rejects invalid filters', async () => {
    const res = await request(app).get('/api/notifications?status=unknown&limit=999');

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(notificationService.listNotifications).not.toHaveBeenCalled();
  });
});
