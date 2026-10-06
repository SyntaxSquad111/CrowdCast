'use strict';

const { pool } = require('../db/pool');
const {
  getNotificationRuntimeConfig,
  processQueuedNotifications,
} = require('../services/notificationDeliveryService');

async function runNotificationWorkerOnce() {
  const config = getNotificationRuntimeConfig();
  const results = await processQueuedNotifications({
    db: pool,
    batchSize: config.batchSize,
    maxAttempts: config.maxAttempts,
  });

  if (results.length) {
    const summary = results.reduce((acc, result) => {
      acc[result.status] = (acc[result.status] || 0) + 1;
      return acc;
    }, {});

    console.log('[NotificationWorker] batch completed:', summary);
  }

  return results;
}

function startNotificationWorker() {
  if (process.env.NODE_ENV === 'test') return null;

  const intervalMs = Number(process.env.NOTIFICATION_WORKER_INTERVAL_MS) || 15000;

  runNotificationWorkerOnce().catch((error) => {
    console.error('[NotificationWorker] Initial run failed:', error.message);
  });

  const timer = setInterval(() => {
    runNotificationWorkerOnce().catch((error) => {
      console.error('[NotificationWorker] Run failed:', error.message);
    });
  }, intervalMs);

  timer.unref();
  console.log('[NotificationWorker] Started. Interval=' + intervalMs + 'ms');

  return { stop: () => clearInterval(timer) };
}

module.exports = { runNotificationWorkerOnce, startNotificationWorker };