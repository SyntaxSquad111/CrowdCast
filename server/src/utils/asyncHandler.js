'use strict';

/**
 * Wraps an async Express route handler to forward any thrown errors
 * to the next() error-handling middleware automatically.
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = { asyncHandler };
