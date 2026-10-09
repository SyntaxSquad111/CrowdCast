'use strict';

const { pool } = require('../db/pool');
const {
  getNotificationRuntimeConfig,
  processQueuedNotifications,
} = require('../services/notificationDeliveryService');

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

  let stopped = false;
  let running = false;
  let activeRun = Promise.resolve();

  const run = () => {
    if (stopped || running) return activeRun;

    running = true;
    activeRun = Promise.resolve()
      .then(() => runOnce())
      .catch((error) => {
        logger.error('[NotificationWorker] Run failed:', error.message);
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
      clearInterval(timer);
      await activeRun;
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
  runNotificationWorkerOnce,
  startNotificationWorker,
};
