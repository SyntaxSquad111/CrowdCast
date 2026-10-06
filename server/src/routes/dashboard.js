'use strict';

const { Router } = require('express');
const { query } = require('express-validator');
const controller = require('../controllers/dashboardController');
const { requireStaffAccess } = require('../middleware/auth');

const router = Router();

router.get(
  '/summary',
  requireStaffAccess,
  [query('date').isDate({ format: 'YYYY-MM-DD' }).withMessage('date must be YYYY-MM-DD.')],
  controller.getDashboardSummary
);

module.exports = router;
