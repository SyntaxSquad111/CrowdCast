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
    // Connection-level advisory lock prevents two worker runs from sending the
    // same notification concurrently without holding a PostgreSQL transaction
    // open while waiting on the external email provider.
    await client.query('SELECT pg_advisory_lock($1)', [notificationId]);

    await client.query('BEGIN');

    const { rows } = await client.query(
      'SELECT id, booking_id, recipient_email, subject, body_text, ' +
      'status, attempts, notification_key ' +
      'FROM notifications WHERE id = $1 AND status = \'queued\' FOR UPDATE',
      [notificationId]
    );

    if (!rows.length) {
      await client.query('COMMIT');
      return { status: 'skipped', notificationId };
    }

    const notification = rows[0];
    const attemptNumber = notification.attempts + 1;

    await client.query(
      'UPDATE notifications SET attempts = $2, last_error = NULL WHERE id = $1',
      [notificationId, attemptNumber]
    );

    await client.query('COMMIT');

    try {
      const result = await sendFn(notification);

      await client.query(
        'UPDATE notifications SET status = \'sent\', provider_message_id = $2, ' +
        'sent_at = NOW(), last_error = NULL WHERE id = $1',
        [notificationId, result.providerMessageId]
      );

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
        'UPDATE notifications SET status = $2, last_error = $3 WHERE id = $1',
        [notificationId, nextStatus, errorMessage]
      );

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
    try {
      await client.query('SELECT pg_advisory_unlock($1)', [notificationId]);
    } catch {
      // Connection release will also release any advisory lock.
    }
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