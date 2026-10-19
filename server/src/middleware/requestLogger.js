'use strict';

const crypto = require('crypto');
const logger = require('../utils/logger');

function getRouteLabel(req) {
  const routePath = req.route?.path;
  if (typeof routePath === 'string') {
    return `${req.baseUrl || ''}${routePath}` || '/';
  }
  if (Array.isArray(routePath) && routePath.every((part) => typeof part === 'string')) {
    return `${req.baseUrl || ''}{${routePath.join('|')}}`;
  }
  // Avoid logging raw unmatched URLs, which may contain user supplied identifiers.
  return 'unmatched';
}

function requestLogger(req, res, next) {
  const requestId = crypto.randomUUID();
  const startedAt = process.hrtime.bigint();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const fields = {
      requestId,
      method: req.method,
      route: getRouteLabel(req),
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
    };

    if (res.statusCode >= 500) {
      logger.error('http.request_completed', fields);
    } else if (res.statusCode >= 400) {
      logger.warn('http.request_completed', fields);
    } else {
      logger.info('http.request_completed', fields);
    }
  });

  next();
}

module.exports = {
  requestLogger,
  getRouteLabel,
};
