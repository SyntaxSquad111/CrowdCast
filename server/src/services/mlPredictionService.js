'use strict';

const DEFAULT_ML_API_URL = 'http://127.0.0.1:8000';
const REQUEST_TIMEOUT_MS = 5000;
const DEFAULT_RETRY_AFTER_SECONDS = 60;
const MAX_RETRY_AFTER_SECONDS = 300;

function getMlApiUrl() {
  return (process.env.ML_API_URL || DEFAULT_ML_API_URL).replace(/\/$/, '');
}

function getRetryAfterSeconds(response) {
  const header = response.headers?.get?.('retry-after');
  if (!header) return DEFAULT_RETRY_AFTER_SECONDS;

  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) {
    return Math.min(Math.ceil(seconds), MAX_RETRY_AFTER_SECONDS);
  }

  const retryAt = Date.parse(header);
  if (Number.isFinite(retryAt)) {
    const remainingSeconds = Math.ceil((retryAt - Date.now()) / 1000);
    if (remainingSeconds > 0) {
      return Math.min(remainingSeconds, MAX_RETRY_AFTER_SECONDS);
    }
  }

  return DEFAULT_RETRY_AFTER_SECONDS;
}

function createPredictionHttpError(response, payload) {
  if (response.status === 429) {
    const error = new Error(
      'The ML prediction service may be waking from idle or temporarily rate-limited. Please retry in about 1 minute.'
    );
    error.statusCode = 503;
    error.retryAfterSeconds = getRetryAfterSeconds(response);
    return error;
  }

  const detail = payload.detail || payload.message || `ML API returned HTTP ${response.status}.`;
  const error = new Error(`ML prediction failed: ${detail}`);
  error.statusCode = response.status >= 500 ? 503 : 502;
  return error;
}

async function requestPrediction(features) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${getMlApiUrl()}/predict`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(process.env.ML_API_KEY ? { 'X-ML-API-Key': process.env.ML_API_KEY } : {}),
      },
      body: JSON.stringify(features),
      signal: controller.signal,
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw createPredictionHttpError(response, payload);
    }

    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeoutError = new Error('ML prediction service timed out.');
      timeoutError.statusCode = 503;
      throw timeoutError;
    }
    if (error.code === 'ECONNREFUSED' || error.cause?.code === 'ECONNREFUSED') {
      const unavailableError = new Error('Visitor-flow prediction service is currently unavailable.');
      unavailableError.statusCode = 503;
      throw unavailableError;
    }
    if (error.statusCode) {
      throw error;
    }
    const serviceError = new Error('Unable to reach the visitor-flow prediction service.');
    serviceError.statusCode = 503;
    throw serviceError;
  } finally {
    clearTimeout(timeout);
  }
}

async function requestPeakPeriods({ date, limit = 5 } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const params = new URLSearchParams();
  if (date) params.set('date', date);
  params.set('limit', String(limit));

  try {
    const response = await fetch(`${getMlApiUrl()}/peak-periods?${params.toString()}`, {
      method: 'GET',
      headers: {
        ...(process.env.ML_API_KEY ? { 'X-ML-API-Key': process.env.ML_API_KEY } : {}),
      },
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (response.status === 429) {
        const error = new Error(
          'The ML peak-period forecast service may be waking from idle or temporarily rate-limited. Please retry in about 1 minute.'
        );
        error.statusCode = 503;
        error.retryAfterSeconds = getRetryAfterSeconds(response);
        throw error;
      }

      const error = new Error('ML peak-period forecast service is temporarily unavailable.');
      error.statusCode = response.status >= 500 ? 503 : 502;
      throw error;
    }
    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeoutError = new Error('ML peak-period forecast service timed out.');
      timeoutError.statusCode = 503;
      throw timeoutError;
    }
    if (error.statusCode) throw error;
    const serviceError = new Error('Unable to reach the ML peak-period forecast service.');
    serviceError.statusCode = 503;
    throw serviceError;
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  requestPrediction,
  requestPeakPeriods,
  getMlApiUrl,
  getRetryAfterSeconds,
  REQUEST_TIMEOUT_MS,
  DEFAULT_RETRY_AFTER_SECONDS,
};
