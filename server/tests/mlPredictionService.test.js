'use strict';

const originalFetch = global.fetch;
const { requestPrediction } = require('../src/services/mlPredictionService');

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
});
