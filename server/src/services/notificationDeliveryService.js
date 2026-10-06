'use strict';

const { pool } = require('../db/pool');

let resendClientPromise;

function parsePositiveInt(value, fallback) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function getNotificationRuntimeConfig() {
  return {
    batchSize: parsePositiveInt(process.env.NOTIFICATION_BATCH_SIZE, 10),
    maxAttempts: parsePositiveInt(process.env.NOTIFICATION_MAX_ATTEMPTS, 3),
  };
}

function getErrorMessage(error) {
  if (!error) return 'Unknown notification delivery error.';
  if (typeof error === 'string') return error;
  if (error.message) return error.message;

  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

async function getResendClient() {
  if (!process.env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY is not configured.');
  }

  if (!resendClientPromise) {
    resendClientPromise = import('resend').then(({ Resend }) => new Resend(process.env.RESEND_API_KEY));
  }

  return resendClientPromise;
}

async function sendNotificationEmail(notification) {
  if (!process.env.RESEND_FROM_EMAIL) {
    throw new Error('RESEND_FROM_EMAIL is not configured.');
  }

  const resend = await getResendClient();
  const { data, error } = await resend.emails.send(
    {
      from: process.env.RESEND_FROM_EMAIL,
      to: [notification.recipient_email],
      subject: notification.subject,
      text: notification.body_text,
    },
    {
      idempotencyKey: notification.notification_key,
    }
  );

  if (error) {
    throw new Error(getErrorMessage(error));
  }

  if (!data?.id) {
    throw new Error('Resend returned no provider message id.');
  }

  return { providerMessageId: data.id };
}

async function processNotification(notificationId, {
  db = pool,
  sendFn = sendNotificationEmail,
  maxAttempts = getNotificationRuntimeConfig().maxAttempts,
} = {}) {
  const client = await db.connect();

  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      'UPDATE notifications AS n ' +
      'SET attempts = n.attempts + 1, locked_at = NOW(), last_error = NULL ' +
      'WHERE n.id = $1 ' +
      'AND n.status = \'queued\' ' +
      'AND (n.locked_at IS NULL OR n.locked_at < NOW() - INTERVAL \'5 minutes\') ' +
      'RETURNING n.id, n.booking_id, n.recipient_email, n.subject, n.body_text, ' +
      'n.status, n.attempts, n.notification_key',
      [notificationId]
    );

    await client.query('COMMIT');

    if (!rows.length) {
      return { status: 'skipped', notificationId };
    }

    const notification = rows[0];
    const attemptNumber = notification.attempts;

    try {
      const result = await sendFn(notification);

      await client.query(
        'UPDATE notifications SET status = \'sent\', provider_message_id = $2, ' +
        'sent_at = NOW(), last_error = NULL, locked_at = NULL WHERE id = $1',
        [notificationId, result.providerMessageId]
      );

      await client.query('COMMIT');

      return {
        status: 'sent',
        notificationId,
        attempts: attemptNumber,
        providerMessageId: result.providerMessageId,
      };
    } catch (error) {
      const errorMessage = getErrorMessage(error).slice(0, 4000);
      const nextStatus = attemptNumber >= maxAttempts ? 'failed' : 'queued';

      await client.query(
        'UPDATE notifications SET status = $2, last_error = $3, locked_at = NULL WHERE id = $1',
        [notificationId, nextStatus, errorMessage]
      );

      await client.query('COMMIT');

      return {
        status: nextStatus,
        notificationId,
        attempts: attemptNumber,
        error: errorMessage,
      };
    }
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve the original error.
    }
    throw error;
  } finally {
    client.release();
  }
}

async function processQueuedNotifications({
  db = pool,
  batchSize = getNotificationRuntimeConfig().batchSize,
  maxAttempts = getNotificationRuntimeConfig().maxAttempts,
  sendFn = sendNotificationEmail,
} = {}) {
  const limit = Math.min(Math.max(Number(batchSize) || 10, 1), 100);

  const { rows } = await db.query(
    'SELECT id FROM notifications ' +
    'WHERE status = \'queued\' ' +
    'AND (locked_at IS NULL OR locked_at < NOW() - INTERVAL \'5 minutes\') ' +
    'ORDER BY created_at ASC, id ASC LIMIT $1',
    [limit]
  );

  const results = [];

  for (const row of rows) {
    results.push(await processNotification(row.id, { db, sendFn, maxAttempts }));
  }

  return results;
}

module.exports = {
  getNotificationRuntimeConfig,
  sendNotificationEmail,
  processNotification,
  processQueuedNotifications,
};