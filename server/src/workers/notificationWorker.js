'use strict';

const { pool } = require('../db/pool');
const {
  getNotificationRuntimeConfig,
  processQueuedNotifications,
} = require('../services/notificationDeliveryService');
const workerMetrics = require('../services/notificationWorkerMetrics');
const { persistNotificationWorkerMetrics } = require('../services/notificationWorkerHeartbeat');

function shouldStartEmbeddedNotificationWorker() {
  if (process.env.NOTIFICATION_WORKER_ENABLED === 'true') return true;
  if (process.env.NOTIFICATION_WORKER_ENABLED === 'false') return false;
  return process.env.NODE_ENV !== 'production';
}

async function runNotificationWorkerOnce({
  db = pool,
  sendFn,
  logger = console,
} = {}) {
  const startedAt = Date.now();
  const config = getNotificationRuntimeConfig();
  const results = await processQueuedNotifications({
    db,
    sendFn,
    batchSize: config.batchSize,
    maxAttempts: config.maxAttempts,
  });

  if (results.length) {
    const summary = results.reduce((acc, result) => {
      acc[result.status] = (acc[result.status] || 0) + 1;
      return acc;
    }, {});

    logger.log('[NotificationWorker] batch completed:', {
      processed: results.length,
      ...summary,
      durationMs: Date.now() - startedAt,
    });
  }

  return results;
}

function startNotificationWorker({
  intervalMs = Number(process.env.NOTIFICATION_WORKER_INTERVAL_MS) || 15000,
  runOnce = runNotificationWorkerOnce,
  logger = console,
  unrefTimer = true,
} = {}) {
  if (process.env.NODE_ENV === 'test') return null;

  const interval = Number(intervalMs) > 0 ? Number(intervalMs) : 15000;
  workerMetrics.markWorkerStarted(interval);

  let stopped = false;
  let running = false;
  let activeRun = Promise.resolve();

  const persistWorkerState = async () => {
    try {
      await persistNotificationWorkerMetrics(workerMetrics.getNotificationWorkerMetrics(), pool);
    } catch (error) {
      // Monitoring must never take down notification delivery. If PostgreSQL
      // is unavailable, the next successful worker cycle will refresh the heartbeat.
      logger.error('[NotificationWorker] Heartbeat update failed:', error.message);
    }
  };

  const run = () => {
    if (stopped || running) return activeRun;

    running = true;
    workerMetrics.recordRunStarted();
    const startedAt = Date.now();

    activeRun = Promise.resolve()
      .then(async () => {
        await persistWorkerState();
        return runOnce();
      })
      .then(async (results) => {
        workerMetrics.recordRunCompleted(results, Date.now() - startedAt);
        await persistWorkerState();
        return results;
      })
      .catch(async (error) => {
        workerMetrics.recordRunFailed(error, Date.now() - startedAt);
        logger.error('[NotificationWorker] Run failed:', error.message);
        await persistWorkerState();
        return [];
      })
      .finally(() => {
        running = false;
      });

    return activeRun;
  };

  run();

  const timer = setInterval(() => {
    run();
  }, interval);

  if (unrefTimer) {
    timer.unref();
  }

  logger.log('[NotificationWorker] Started. Interval=' + interval + 'ms');

  return {
    stop: async () => {
      if (stopped) {
        return activeRun;
      }

      stopped = true;
      workerMetrics.markWorkerStopping();
      clearInterval(timer);
      await activeRun;
      workerMetrics.markWorkerStopped();
      await persistWorkerState();
      logger.log('[NotificationWorker] Stopped.');
    },
  };
}

if (require.main === module) {
  const worker = startNotificationWorker({ unrefTimer: false });
  let shuttingDown = false;

  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;

    console.log('[NotificationWorker] Shutdown signal received:', signal);

    try {
      await worker?.stop();
      await pool.end();
      process.exit(0);
    } catch (error) {
      console.error('[NotificationWorker] Shutdown failed:', error.message);
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  process.on('SIGINT', () => {
    void shutdown('SIGINT');
  });
}

module.exports = {
  shouldStartEmbeddedNotificationWorker,
  runNotificationWorkerOnce,
  startNotificationWorker,
};
