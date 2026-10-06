'use strict';

const { Router } = require('express');
const { param } = require('express-validator');
const controller = require('../controllers/predictionController');
const { requireStaffAccess } = require('../middleware/auth');

const router = Router();

router.get(
  '/slots/:slotId',
  requireStaffAccess,
  [param('slotId').isInt({ min: 1 }).withMessage('Slot ID must be a positive integer.')],
  controller.getSlotPrediction
);

module.exports = router;
