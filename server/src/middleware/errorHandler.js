'use strict';

const logger = require('../utils/logger');
const { getRouteLabel } = require('./requestLogger');

/**
 * Central error-handling middleware.
 * Technical details are logged as structured JSON and are never returned for
 * internal errors in production.
 */
function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  const isDev = process.env.NODE_ENV === 'development';
  const status = err.statusCode || err.status || 500;

  const logFields = {
    requestId: req.requestId || null,
    method: req.method,
    route: getRouteLabel(req),
    statusCode: status,
    errorName: err.name || 'Error',
    errorCode: err.code || null,
    message: err.message || 'Unknown error',
    ...(isDev && { stack: err.stack }),
  };

  // Expected client errors are warnings; server failures are errors.
  if (status >= 500) {
    logger.error('http.request_error', logFields);
  } else if (status >= 400) {
    logger.warn('http.request_error', logFields);
  } else {
    logger.info('http.request_error', logFields);
  }

  // Temporary upstream failures can tell clients when to retry.
  if (Number.isFinite(err.retryAfterSeconds) && err.retryAfterSeconds > 0) {
    res.set('Retry-After', String(Math.ceil(err.retryAfterSeconds)));
  }

  // User-friendly messages for known database errors.
  let userMessage = err.message;

  if (err.code === '23505') {
    // PostgreSQL unique constraint violation.
    if (err.constraint?.includes('slots')) {
      userMessage = 'A slot with this date and start time already exists.';
    } else {
      userMessage = 'A duplicate entry was detected. Please check your input.';
    }
  } else if (err.code === '23503') {
    // Foreign key violation.
    userMessage = 'Referenced record does not exist. Please check your input.';
  } else if (err.code === '23514') {
    // Check constraint violation.
    userMessage = 'One or more values are outside the allowed range.';
  } else if (status === 500 && !isDev) {
    // Generic server error — never expose internals in production.
    userMessage = 'An unexpected error occurred. Please try again later.';
  }

  res.status(status).json({
    success: false,
    message: userMessage,
    ...(req.requestId && { requestId: req.requestId }),
    ...(isDev && status !== 500 && { stack: err.stack }),
  });
}

module.exports = errorHandler;
