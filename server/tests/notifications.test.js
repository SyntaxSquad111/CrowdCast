'use strict';

jest.mock('../src/middleware/auth', () => ({
  requireStaffAccess: (req, res, next) => next(),
  requireAdminAccess: (req, res, next) => next(),
  requireClerkAuth: (req, res, next) => next(),
}));

jest.mock('../src/services/notificationService', () => ({
  listNotifications: jest.fn(),
  getNotificationStats: jest.fn(),
  getNotificationOperationalHealth: jest.fn(),
}));

jest.mock('../src/services/notificationWorkerMetrics', () => ({
  getNotificationWorkerMetrics: jest.fn(),
}));

const request = require('supertest');
const app = require('../server');
const notificationService = require('../src/services/notificationService');
const workerMetrics = require('../src/services/notificationWorkerMetrics');

describe('Notifications API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    workerMetrics.getNotificationWorkerMetrics.mockReturnValue({
      status: 'running',
      startedAt: '2026-10-09T10:00:00.000Z',
      stoppedAt: null,
      lastRunAt: '2026-10-09T10:00:10.000Z',
      lastRunStatus: 'success',
      lastRunDurationMs: 210,
      lastRunProcessed: 2,
      lastRunSummary: { sent: 2 },
      lastError: null,
      consecutiveFailures: 0,
      totalRuns: 4,
      totalProcessed: 8,
      totalSent: 8,
      totalQueued: 0,
      totalFailed: 0,
      totalSkipped: 0,
      processId: 1234,
      intervalMs: 15000,
    });
  });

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

  test('returns notification operational health', async () => {
    notificationService.getNotificationOperationalHealth.mockResolvedValue({
      total: 10,
      queued: 1,
      sent: 8,
      failed: 1,
      oldest_queued_at: '2026-10-09T09:59:00.000Z',
      latest_sent_at: '2026-10-09T10:00:10.000Z',
      latest_updated_at: '2026-10-09T10:00:10.000Z',
    });

    const res = await request(app).get('/api/notifications/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.queue.queued).toBe(1);
    expect(res.body.data.worker.lastRunStatus).toBe('success');
    expect(res.body.data.process.pid).toBe(process.pid);
    expect(notificationService.getNotificationOperationalHealth).toHaveBeenCalledWith(expect.anything());
    expect(workerMetrics.getNotificationWorkerMetrics).toHaveBeenCalledTimes(1);
  });

  test('rejects invalid filters', async () => {
    const res = await request(app).get('/api/notifications?status=unknown&limit=999');

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(notificationService.listNotifications).not.toHaveBeenCalled();
  });
});
