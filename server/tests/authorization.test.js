'use strict';

jest.mock('../src/middleware/auth', () => ({
  requireStaffAccess: (req, res, next) => next(),
  requireClerkAuth: (req, res, next) => next(),
  requireAdminAccess: (req, res) => res.status(403).json({
    success: false,
    message: 'You do not have permission to access this resource.',
  }),
}));

const request = require('supertest');
const app = require('../server');

describe('Role-based API authorization', () => {
  test('blocks slot creation for non-admin users', async () => {
    const res = await request(app)
      .post('/api/slots')
      .send({
        date: '2099-12-20',
        start_time: '10:00',
        end_time: '11:00',
        capacity: 100,
      });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/permission/i);
  });

  test('blocks slot status changes for non-admin users', async () => {
    const res = await request(app)
      .patch('/api/slots/10/status')
      .send({ status: 'closed' });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.message).toMatch(/permission/i);
  });

  test('allows staff dashboard endpoint through staff access', async () => {
    jest.resetModules();
    jest.doMock('../src/middleware/auth', () => ({
      requireStaffAccess: (req, res, next) => next(),
      requireClerkAuth: (req, res, next) => next(),
      requireAdminAccess: (req, res, next) => next(),
    }));
    jest.doMock('../src/services/dashboardService', () => ({
      getDashboardSummary: jest.fn().mockResolvedValue({
        date: '2099-12-20',
        metrics: {
          total_bookings: 0,
          active_bookings: 0,
          completed_bookings: 0,
          cancelled_bookings: 0,
          booked_visitors: 0,
          completed_visitors: 0,
          current_crowd: 0,
          active_visitors: 0,
          active_scan_bookings: 0,
          exited_bookings: 0,
        },
        slots: [],
        alerts: [],
      }),
    }));

    const staffApp = require('../server');
    const res = await request(staffApp).get('/api/dashboard/summary?date=2099-12-20');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);

    jest.dontMock('../src/middleware/auth');
    jest.dontMock('../src/services/dashboardService');
  });
});
