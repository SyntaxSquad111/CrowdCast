'use strict';

const { Router } = require('express');
const { query } = require('express-validator');
const controller = require('../controllers/analyticsController');
const { requireAdminAccess } = require('../middleware/auth');

const router = Router();

router.get(
  '/summary',
  requireAdminAccess,
  [
    query('from')
      .isDate({ format: 'YYYY-MM-DD' })
      .withMessage('from must be YYYY-MM-DD.'),
    query('to')
      .isDate({ format: 'YYYY-MM-DD' })
      .withMessage('to must be YYYY-MM-DD.'),
  ],
  controller.getAnalyticsSummary
);

module.exports = router;
