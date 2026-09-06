'use strict';

const { validationResult } = require('express-validator');
const bookingService = require('../services/bookingService');
const { asyncHandler } = require('../utils/asyncHandler');

const getBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.getBookingByRef(req.params.ref);
  if (!booking) {
    return res.status(404).json({ success: false, message: 'No booking found with that reference.' });
  }
  res.json({ success: true, data: booking });
});

const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await bookingService.cancelBooking(req.params.ref);
  res.json({ success: true, data: booking, message: 'Booking cancelled successfully.' });
});

const rescheduleBooking = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }
  const booking = await bookingService.rescheduleBooking(req.params.ref, req.body.new_slot_id);
  res.json({ success: true, data: booking, message: 'Booking rescheduled successfully.' });
});

module.exports = { getBooking, cancelBooking, rescheduleBooking };
