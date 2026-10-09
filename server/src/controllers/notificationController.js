'use strict';

const { validationResult } = require('express-validator');
const notificationService = require('../services/notificationService');
const db = require('../db/pool');
const { asyncHandler } = require('../utils/asyncHandler');
const { getNotificationWorkerMetrics } = require('../services/notificationWorkerMetrics');

const listNotifications = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) return res.status(422).json({ success: false, errors: errors.array() });

  const notifications = await notificationService.listNotifications(db, {
    status: req.query.status,
    limit: req.query.limit,
  });

  res.json({ success: true, data: notifications });
});

const getNotificationStats = asyncHandler(async (req, res) => {
  const stats = await notificationService.getNotificationStats(db);
  res.json({ success: true, data: stats });
});

const getNotificationHealth = asyncHandler(async (req, res) => {
  const queue = await notificationService.getNotificationOperationalHealth(db);
  const worker = getNotificationWorkerMetrics();

  res.json({
    success: true,
    data: {
      queue,
      worker,
      process: {
        pid: process.pid,
        environment: process.env.NODE_ENV || 'development',
      },
    },
  });
});

module.exports = {
  listNotifications,
  getNotificationStats,
  getNotificationHealth,
};
