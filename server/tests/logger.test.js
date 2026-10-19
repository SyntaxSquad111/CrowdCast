'use strict';

jest.mock('crypto', () => ({
  randomUUID: jest.fn(() => 'test-request-id'),
}));

const express = require('express');
const request = require('supertest');
const logger = require('../src/utils/logger');
const { requestLogger } = require('../src/middleware/requestLogger');

describe('structured operational logger', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('writes JSON logs and redacts credentials from fields and message text', () => {
    const output = jest.spyOn(console, 'log').mockImplementation(() => {});

    logger.info('test.redaction', {
      requestId: 'req-123',
      authorization: 'Bearer very-secret-token',
      databaseUrl: 'postgresql://alice:super-secret@db.example/test',
      nested: {
        apiKey: 're_123456789012345678901234',
      },
      message: 'failed with password=hunter2 and Bearer another-secret-token',
    });

    expect(output).toHaveBeenCalledTimes(1);
    const entry = JSON.parse(output.mock.calls[0][0]);

    expect(entry).toMatchObject({
      event: 'test.redaction',
      level: 'info',
      service: 'crowdcast',
      requestId: 'req-123',
      authorization: '[REDACTED]',
      databaseUrl: '[REDACTED]',
      nested: {
        apiKey: '[REDACTED]',
      },
    });
    expect(entry.timestamp).toBeDefined();
    expect(entry.message).not.toContain('hunter2');
    expect(entry.message).not.toContain('another-secret-token');
    expect(output.mock.calls[0][0]).not.toContain('super-secret');
  });

  test('request logs include request id, route template, status, and duration', async () => {
    const output = jest.spyOn(console, 'log').mockImplementation(() => {});
    const app = express();
    app.use(requestLogger);
    app.get('/bookings/:bookingRef', (req, res) => {
      res.status(200).json({ success: true });
    });

    const response = await request(app).get('/bookings/private-booking-ref?token=private-query-token');

    expect(response.status).toBe(200);
    expect(response.headers['x-request-id']).toBe('test-request-id');
    const logLine = output.mock.calls
      .map(([line]) => {
        try { return JSON.parse(line); } catch { return null; }
      })
      .find((entry) => entry?.event === 'http.request_completed');

    expect(logLine).toMatchObject({
      event: 'http.request_completed',
      level: 'info',
      requestId: 'test-request-id',
      method: 'GET',
      route: '/bookings/:bookingRef',
      statusCode: 200,
    });
    expect(logLine.durationMs).toEqual(expect.any(Number));
    expect(JSON.stringify(logLine)).not.toContain('private-booking-ref');
    expect(JSON.stringify(logLine)).not.toContain('private-query-token');
  });
});
