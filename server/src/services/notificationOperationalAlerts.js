'use strict';

const DEFAULTS = Object.freeze({
  workerFailureCount: 3,
  queuedCount: 50,
  oldestQueuedAgeMs: 300000,
});

function positiveInteger(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function resolveThresholds(overrides = {}) {
  return {
    workerFailureCount: positiveInteger(
      overrides.workerFailureCount ?? process.env.NOTIFICATION_WORKER_FAILURE_ALERT_THRESHOLD,
      DEFAULTS.workerFailureCount
    ),
    queuedCount: positiveInteger(
      overrides.queuedCount ?? process.env.NOTIFICATION_QUEUE_ALERT_THRESHOLD,
      DEFAULTS.queuedCount
    ),
    oldestQueuedAgeMs: positiveInteger(
      overrides.oldestQueuedAgeMs ?? process.env.NOTIFICATION_OLDEST_QUEUE_AGE_ALERT_MS,
      DEFAULTS.oldestQueuedAgeMs
    ),
  };
}

function buildNotificationAlerts(queue = {}, worker = {}, options = {}) {
  const thresholds = resolveThresholds(options.thresholds);
  const now = options.now ?? Date.now();
  const alerts = [];
  const workerStatus = worker.status || 'unknown';
  const consecutiveFailures = Number(worker.consecutiveFailures) || 0;
  const queued = Number(queue.queued) || 0;

  if (workerStatus === 'unknown') {
    alerts.push({
      code: 'notification_worker_heartbeat_missing',
      severity: 'warning',
      message: 'No notification worker heartbeat has been recorded.',
      action: 'Check that the dedicated notification worker is deployed and can connect to PostgreSQL.',
    });
  } else if (workerStatus === 'stale') {
    alerts.push({
      code: 'notification_worker_heartbeat_stale',
      severity: 'critical',
      message: 'The notification worker heartbeat is stale.',
      observedHeartbeatAgeMs: worker.heartbeatAgeMs,
      thresholdMs: worker.staleAfterMs,
      action: 'Check worker process health, database connectivity, and recent worker logs.',
    });
  } else if (workerStatus === 'degraded' || workerStatus === 'stopped') {
    alerts.push({
      code: 'notification_worker_not_running',
      severity: 'critical',
      message: `The notification worker reports status "${workerStatus}".`,
      action: 'Restart or redeploy the worker after checking the failure logs.',
    });
  }

  if (consecutiveFailures >= thresholds.workerFailureCount) {
    alerts.push({
      code: 'notification_worker_repeated_failures',
      severity: 'critical',
      message: 'The notification worker has reached the consecutive-failure threshold.',
      observed: consecutiveFailures,
      threshold: thresholds.workerFailureCount,
      action: 'Inspect worker error logs and verify database and Resend connectivity.',
    });
  }

  if (queued >= thresholds.queuedCount) {
    alerts.push({
      code: 'notification_queue_backlog',
      severity: 'warning',
      message: 'The number of queued notifications has reached the backlog threshold.',
      observed: queued,
      threshold: thresholds.queuedCount,
      action: 'Check worker heartbeats, delivery attempts, and provider errors; requeue failed items only after the cause is understood.',
    });
  }

  if (queue.oldest_queued_at) {
    const oldestTimestamp = new Date(queue.oldest_queued_at).getTime();
    if (Number.isFinite(oldestTimestamp)) {
      const oldestQueuedAgeMs = Math.max(0, now - oldestTimestamp);
      if (oldestQueuedAgeMs >= thresholds.oldestQueuedAgeMs) {
        alerts.push({
          code: 'notification_oldest_queue_age',
          severity: 'critical',
          message: 'The oldest queued notification has exceeded the delivery-age threshold.',
          observedAgeMs: oldestQueuedAgeMs,
          thresholdMs: thresholds.oldestQueuedAgeMs,
          action: 'Inspect worker health, provider failures, and queue processing throughput.',
        });
      }
    }
  }

  return alerts;
}

module.exports = {
  DEFAULTS,
  resolveThresholds,
  buildNotificationAlerts,
};
