'use strict';

const { Router } = require('express');
const { body, param } = require('express-validator');
const controller = require('../controllers/bookingController');

const router = Router();

// GET /api/bookings/:ref
router.get('/:ref', controller.getBooking);

// PATCH /api/bookings/:ref/cancel
router.patch('/:ref/cancel', controller.cancelBooking);

// PATCH /api/bookings/:ref/reschedule
router.patch(
  '/:ref/reschedule',
  [
    body('new_slot_id').isInt({ min: 1 }).withMessage('new_slot_id must be a valid slot ID.'),
  ],
  controller.rescheduleBooking
);

module.exports = router;
