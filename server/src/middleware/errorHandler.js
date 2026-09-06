'use strict';

/**
 * Central error-handling middleware.
 * Catches all errors forwarded via next(err).
 *
 * Rules:
 * - Log the full technical error server-side.
 * - Send a clean, user-friendly message to the client.
 * - Never expose stack traces in production.
 */
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  const isDev = process.env.NODE_ENV === 'development';

  // Structured server-side log
  console.error('[Error]', {
    method: req.method,
    url: req.originalUrl,
    message: err.message,
    ...(isDev && { stack: err.stack }),
  });

  // Determine HTTP status
  const status = err.statusCode || err.status || 500;

  // User-friendly messages for known database errors
  let userMessage = err.message;

  if (err.code === '23505') {
    // PostgreSQL unique constraint violation
    if (err.constraint?.includes('slots')) {
      userMessage = 'A slot with this date and start time already exists.';
    } else {
      userMessage = 'A duplicate entry was detected. Please check your input.';
    }
  } else if (err.code === '23503') {
    // Foreign key violation
    userMessage = 'Referenced record does not exist. Please check your input.';
  } else if (err.code === '23514') {
    // Check constraint violation
    userMessage = 'One or more values are outside the allowed range.';
  } else if (status === 500 && !isDev) {
    // Generic server error — never expose internals in production
    userMessage = 'An unexpected error occurred. Please try again later.';
  }

  res.status(status).json({
    success: false,
    message: userMessage,
    ...(isDev && status !== 500 && { stack: err.stack }),
  });
}

module.exports = errorHandler;
