'use strict';

const { Router } = require('express');
const { param, query } = require('express-validator');
const controller = require('../controllers/notificationController');
const { requireAdminAccess } = require('../middleware/auth');

const router = Router();

router.get(
  '/',
  requireAdminAccess,
  [
    query('status').optional().isIn(['queued', 'sent', 'failed'])
      .withMessage('status must be queued, sent, or failed.'),
    query('limit').optional().isInt({ min: 1, max: 100 })
      .withMessage('limit must be between 1 and 100.'),
  ],
  controller.listNotifications
);

router.get('/stats', requireAdminAccess, controller.getNotificationStats);
router.get('/health', requireAdminAccess, controller.getNotificationHealth);

router.post(
  '/:notificationId/requeue',
  requireAdminAccess,
  [
    param('notificationId').isInt({ min: 1 })
      .withMessage('notificationId must be a positive integer.'),
  ],
  controller.requeueNotification
);

module.exports = router;
