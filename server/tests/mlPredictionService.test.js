'use strict';

const originalFetch = global.fetch;
const { requestPrediction, requestPeakPeriods } = require('../src/services/mlPredictionService');

describe('ML prediction service client', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ predicted_visitors: 12.5 }),
    });
    delete process.env.ML_API_KEY;
    process.env.ML_API_URL = 'https://crowdcast-ml.example.com';
  });

  afterAll(() => {
    global.fetch = originalFetch;
    delete process.env.ML_API_KEY;
    delete process.env.ML_API_URL;
  });

  test('sends the ML API key when configured', async () => {
    process.env.ML_API_KEY = 'test-ml-key';

    await requestPrediction({
      capacity: 100,
      booking_count: 3,
      booked_visitors: 8,
      day_of_week: 1,
      slot_hour: 10,
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://crowdcast-ml.example.com/predict',
      expect.objectContaining({
        headers: {
          'Content-Type': 'application/json',
          'X-ML-API-Key': 'test-ml-key',
        },
      })
    );
  });

  test('does not send an ML API key when the integration is not configured', async () => {
    await requestPrediction({
      capacity: 100,
      booking_count: 3,
      booked_visitors: 8,
      day_of_week: 1,
      slot_hour: 10,
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://crowdcast-ml.example.com/predict',
      expect.objectContaining({
        headers: {
          'Content-Type': 'application/json',
        },
      })
    );
  });

  test('maps an upstream ML rate limit to a retryable service-unavailable error', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: { get: (name) => name.toLowerCase() === 'retry-after' ? '45' : null },
      json: async () => ({ detail: 'Too many requests.' }),
    });

    await expect(requestPrediction({
      capacity: 100,
      booking_count: 3,
      booked_visitors: 8,
      day_of_week: 1,
      slot_hour: 10,
    })).rejects.toMatchObject({
      statusCode: 503,
      retryAfterSeconds: 45,
      message: expect.stringContaining('retry in about 1 minute'),
    });
  });

  test('uses a safe retry delay when the ML service rate limit has no Retry-After header', async () => {
    global.fetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      headers: { get: () => null },
      json: async () => ({}),
    });

    await expect(requestPrediction({
      capacity: 100,
      booking_count: 3,
      booked_visitors: 8,
      day_of_week: 1,
      slot_hour: 10,
    })).rejects.toMatchObject({
      statusCode: 503,
      retryAfterSeconds: 60,
    });
  });

  test('returns retry guidance when an ML prediction request times out during cold start', async () => {
    const timeout = new Error('request aborted');
    timeout.name = 'AbortError';
    global.fetch.mockRejectedValueOnce(timeout);

    await expect(requestPrediction({
      capacity: 100,
      booking_count: 3,
      booked_visitors: 8,
      day_of_week: 1,
      slot_hour: 10,
    })).rejects.toMatchObject({
      statusCode: 503,
      retryAfterSeconds: 60,
      message: expect.stringContaining('retry in about 1 minute'),
    });
  });

  test('returns retry guidance when the ML service connection is unavailable', async () => {
    const connectionError = new Error('connection refused');
    connectionError.code = 'ECONNREFUSED';
    global.fetch.mockRejectedValueOnce(connectionError);

    await expect(requestPrediction({
      capacity: 100,
      booking_count: 3,
      booked_visitors: 8,
      day_of_week: 1,
      slot_hour: 10,
    })).rejects.toMatchObject({
      statusCode: 503,
      retryAfterSeconds: 60,
      message: expect.stringContaining('retry in about 1 minute'),
    });
  });

  test('sends the ML API key when requesting peak-period forecasts', async () => {
    process.env.ML_API_KEY = 'test-ml-key';
    const payload = {
      available: false,
      status: 'insufficient_history',
      reason: 'insufficient_observed_rows',
      peak_periods: [],
    };
    global.fetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => payload,
    });

    const result = await requestPeakPeriods({ date: '2026-10-20', limit: 3 });

    expect(result).toEqual(payload);
    expect(global.fetch).toHaveBeenCalledWith(
      'https://crowdcast-ml.example.com/peak-periods?date=2026-10-20&limit=3',
      expect.objectContaining({
        method: 'GET',
        headers: { 'X-ML-API-Key': 'test-ml-key' },
      }),
    );
  });

  test('maps peak-period network failures to a safe service error', async () => {
    global.fetch.mockRejectedValueOnce(new Error('postgresql://user:secret@private-db/test'));

    await expect(requestPeakPeriods({ limit: 5 })).rejects.toMatchObject({
      statusCode: 503,
      message: 'Unable to reach the ML peak-period forecast service. Please retry in about 1 minute.',
    });
  });
});
