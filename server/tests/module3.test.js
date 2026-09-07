'use strict';

jest.mock('../src/services/slotPredictionService', () => ({
  getSlotPrediction: jest.fn(),
}));

const request = require('supertest');
const app = require('../server');
const slotPredictionService = require('../src/services/slotPredictionService');

describe('Visitor Flow Prediction API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('returns a successful slot prediction', async () => {
    slotPredictionService.getSlotPrediction.mockResolvedValue({
      slot_id: 10,
      date: '2026-09-08',
      start_time: '10:00:00',
      end_time: '11:00:00',
      capacity: 100,
      booking_count: 3,
      booked_visitors: 8,
      day_of_week: 1,
      slot_hour: 10,
      predicted_visitors: 19.55,
      predicted_occupancy_percent: 19.55,
      crowd_level: 'Available',
      booked_occupancy_percent: 8,
    });

    const res = await request(app).get('/api/predictions/slots/10');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.slot_id).toBe(10);
    expect(res.body.data.predicted_visitors).toBe(19.55);
    expect(res.body.data.crowd_level).toBe('Available');
    expect(slotPredictionService.getSlotPrediction).toHaveBeenCalledWith('10');
  });

  test('returns 404 when the requested slot does not exist', async () => {
    const error = new Error('Slot not found.');
    error.statusCode = 404;
    slotPredictionService.getSlotPrediction.mockRejectedValue(error);

    const res = await request(app).get('/api/predictions/slots/999999');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/slot not found/i);
  });

  test('returns 503 when the ML prediction service is unavailable', async () => {
    const error = new Error('Visitor-flow prediction service is currently unavailable.');
    error.statusCode = 503;
    slotPredictionService.getSlotPrediction.mockRejectedValue(error);

    const res = await request(app).get('/api/predictions/slots/10');

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/prediction service is currently unavailable/i);
  });

  test('returns 503 when the ML prediction service times out', async () => {
    const error = new Error('ML prediction service timed out.');
    error.statusCode = 503;
    slotPredictionService.getSlotPrediction.mockRejectedValue(error);

    const res = await request(app).get('/api/predictions/slots/10');

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/timed out/i);
  });

  test('rejects an invalid slot id before calling the service', async () => {
    const res = await request(app).get('/api/predictions/slots/not-a-number');

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
    expect(slotPredictionService.getSlotPrediction).not.toHaveBeenCalled();
  });
});

jest.mock('../src/db/pool', () => ({
  query: jest.fn(),
}));

jest.mock('../src/services/mlPredictionService', () => ({
  requestPrediction: jest.fn(),
}));

describe('Slot Prediction Service', () => {
  let db;
  let requestPrediction;
  let getSlotPrediction;

  beforeAll(() => {
    db = require('../src/db/pool');
    requestPrediction = require('../src/services/mlPredictionService').requestPrediction;
    getSlotPrediction = require('../src/services/slotPredictionService').getSlotPrediction;
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('excludes cancelled bookings from prediction features', async () => {
    db.query.mockResolvedValue({
      rows: [{
        id: 10,
        date: '2026-09-08',
        start_time: '10:00:00',
        end_time: '11:00:00',
        capacity: 100,
        booking_count: 2,
        booked_visitors: 8,
        day_of_week: 1,
        slot_hour: 10,
      }],
    });
    requestPrediction.mockResolvedValue({
      predicted_visitors: 19.55,
      predicted_occupancy_percent: 19.55,
      crowd_level: 'Available',
    });

    const result = await getSlotPrediction(10);

    expect(result.booking_count).toBe(2);
    expect(result.booked_visitors).toBe(8);
    expect(requestPrediction).toHaveBeenCalledWith({
      capacity: 100,
      booking_count: 2,
      booked_visitors: 8,
      day_of_week: 1,
      slot_hour: 10,
    });

    const query = db.query.mock.calls[0][0];
    expect(query).toMatch(/status\s*!=\s*'cancelled'/i);
  });
});
