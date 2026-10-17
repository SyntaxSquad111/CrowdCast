'use strict';

const { Router } = require('express');
const { body, param } = require('express-validator');
const controller = require('../controllers/bookingController');
const { requireBookingManagement } = require('../middleware/bookingManagementAuth');

const router = Router();

const bookingRefRule = param('ref')
  .matches(/^SE-\d{6}-[A-F0-9]{4}$/i)
  .withMessage('A valid booking reference is required.');

// Request a secure link without revealing whether the reference exists.
router.post('/:ref/management-link', bookingRefRule, controller.requestManagementLink);

// A reference by itself is an identifier, not authorization.
router.get('/:ref', bookingRefRule, requireBookingManagement, controller.getBooking);
router.patch('/:ref/cancel', bookingRefRule, requireBookingManagement, controller.cancelBooking);
router.patch(
  '/:ref/reschedule',
  bookingRefRule,
  requireBookingManagement,
  body('new_slot_id').isInt({ min: 1 }).withMessage('new_slot_id must be a valid slot ID.'),
  controller.rescheduleBooking
);

module.exports = router;
