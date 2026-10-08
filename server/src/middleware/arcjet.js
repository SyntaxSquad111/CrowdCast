'use strict';

/**
 * Arcjet is currently ESM-only. This CommonJS project loads it lazily with
 * dynamic import so we do not have to rewrite the existing server to ESM.
 *
 * Current Arcjet Node SDK requires Node.js 22.21.0+.
 */
let arcjetClientPromise = null;
let loadWarningShown = false;
let disabledWarningShown = false;

function isArcjetEnabled() {
  return process.env.ARCJET_ENABLED !== 'false';
}

function getArcjetClient() {
  if (!isArcjetEnabled() || !process.env.ARCJET_KEY) return Promise.resolve(null);

  if (!arcjetClientPromise) {
    arcjetClientPromise = import('@arcjet/node')
      .then(({ default: arcjet, tokenBucket }) => {
        const mode = process.env.ARCJET_MODE || (process.env.NODE_ENV === 'production' ? 'LIVE' : 'DRY_RUN');

        return arcjet({
          key: process.env.ARCJET_KEY,
          rules: [
            tokenBucket({
              mode,
              refillRate: 60,
              interval: 60,
              capacity: 60,
            }),
          ],
        });
      })
      .catch((error) => {
        arcjetClientPromise = null;
        throw error;
      });
  }

  return arcjetClientPromise;
}

/**
 * Apply a global API rate limit. Development runs in DRY_RUN so
 * requests are observed without being blocked. Production uses LIVE mode.
 *
 * The first version intentionally tracks by client IP. Once authenticated
 * traffic is established, we can add user-scoped policies for expensive
 * endpoints such as ML predictions.
 */
async function arcjetRateLimit(req, res, next) {
  if (process.env.NODE_ENV === 'test') {
    return next();
  }

  if (!isArcjetEnabled()) {
    if (!disabledWarningShown) {
      console.warn('[Arcjet] ARCJET_ENABLED=false; request protection is disabled.');
      disabledWarningShown = true;
    }
    return next();
  }

  if (!process.env.ARCJET_KEY) {
    if (!loadWarningShown) {
      console.warn('[Arcjet] ARCJET_KEY is not configured; rate limiting is disabled.');
      loadWarningShown = true;
    }
    return next();
  }

  try {
    const aj = await getArcjetClient();

    if (!aj) {
      return next();
    }

    const decision = await aj.protect(req, { requested: 1 });

    if (decision.isDenied()) {
      if (decision.reason.isRateLimit()) {
        return res.status(429).json({
          success: false,
          message: 'Too many requests. Please try again later.',
        });
      }

      return res.status(403).json({
        success: false,
        message: 'Request blocked by application security policy.',
      });
    }

    next();
  } catch (error) {
    if (process.env.NODE_ENV === 'production') {
      return next(error);
    }

    console.warn('[Arcjet] Development request protection unavailable:', error.message);
    next();
  }
}

module.exports = { arcjetRateLimit };
