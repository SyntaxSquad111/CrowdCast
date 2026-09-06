'use strict';

const { validationResult } = require('express-validator');
const schoolGroupService = require('../services/schoolGroupService');
const bookingService = require('../services/bookingService');
const { asyncHandler } = require('../utils/asyncHandler');

/**
 * POST /api/school-groups
 * Registers a school group and immediately creates a confirmed booking.
 */
const registerSchoolGroup = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const {
    coordinator_name, school_name, school_email, school_phone,
    city, student_count, staff_count, notes,
    slot_id,
  } = req.body;

  const totalCount = parseInt(student_count, 10) + parseInt(staff_count, 10);

  // Create school group record
  const schoolGroup = await schoolGroupService.createSchoolGroup({
    coordinator_name, school_name, school_email, school_phone,
    city,
    student_count: parseInt(student_count, 10),
    staff_count: parseInt(staff_count, 10),
    notes,
  });

  // Create booking with capacity validation
  const booking = await bookingService.createBooking({
    slot_id,
    visitor_count: totalCount,
    booking_type: 'school',
    visitor_id: null,
    school_group_id: schoolGroup.id,
  });

  res.status(201).json({
    success: true,
    data: {
      school_group: schoolGroup,
      booking,
      total_visitors: totalCount,
    },
  });
});

module.exports = { registerSchoolGroup };
