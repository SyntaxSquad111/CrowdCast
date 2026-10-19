'use strict';

const {
  DEFAULTS,
  resolveThresholds,
  buildNotificationAlerts,
} = require('../src/services/notificationOperationalAlerts');

describe('notification operational alert thresholds', () => {
  const now = Date.parse('2026-10-19T12:00:00.000Z');

  test('uses documented defaults for invalid or missing thresholds', () => {
    expect(resolveThresholds()).toEqual({
      workerFailureCount: DEFAULTS.workerFailureCount,
      queuedCount: DEFAULTS.queuedCount,
      oldestQueuedAgeMs: DEFAULTS.oldestQueuedAgeMs,
    });
    expect(resolveThresholds({
      workerFailureCount: 0,
      queuedCount: 'not-a-number',
      oldestQueuedAgeMs: -1,
    })).toEqual(DEFAULTS);
  });

  test('alerts when the worker heartbeat is missing', () => {
    const alerts = buildNotificationAlerts(
      { queued: 0 },
      { status: 'unknown', consecutiveFailures: 0 },
      { now }
    );

    expect(alerts).toEqual([
      expect.objectContaining({
        code: 'notification_worker_heartbeat_missing',
        severity: 'warning',
      }),
    ]);
  });

  test('alerts on stale worker and repeated failures', () => {
    const alerts = buildNotificationAlerts(
      { queued: 0 },
      {
        status: 'stale',
        heartbeatAgeMs: 180000,
        staleAfterMs: 120000,
        consecutiveFailures: 3,
      },
      {
        now,
        thresholds: { workerFailureCount: 3 },
      }
    );

    expect(alerts.map((alert) => alert.code)).toEqual([
      'notification_worker_heartbeat_stale',
      'notification_worker_repeated_failures',
    ]);
    expect(alerts.every((alert) => alert.severity === 'critical')).toBe(true);
  });

  test('alerts on excessive queue backlog and old queued notifications', () => {
    const alerts = buildNotificationAlerts(
      {
        queued: 51,
        oldest_queued_at: new Date(now - 360000).toISOString(),
      },
      { status: 'running', consecutiveFailures: 0 },
      {
        now,
        thresholds: {
          queuedCount: 50,
          oldestQueuedAgeMs: 300000,
        },
      }
    );

    expect(alerts.map((alert) => alert.code)).toEqual([
      'notification_queue_backlog',
      'notification_oldest_queue_age',
    ]);
  });

  test('does not alert when queue and worker are within thresholds', () => {
    const alerts = buildNotificationAlerts(
      { queued: 2, oldest_queued_at: new Date(now - 10000).toISOString() },
      { status: 'running', consecutiveFailures: 0 },
      { now }
    );

    expect(alerts).toEqual([]);
  });
});
