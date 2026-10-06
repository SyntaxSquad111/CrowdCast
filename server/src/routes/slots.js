'use strict';

const { Router } = require('express');
const { body, query, param } = require('express-validator');
const controller = require('../controllers/slotController');
const { requireStaffAccess, requireAdminAccess } = require('../middleware/auth');

const router = Router();

// Validation rules
const slotCreateRules = [
  body('date').isDate({ format: 'YYYY-MM-DD' }).withMessage('date must be a valid date (YYYY-MM-DD).'),
  body('start_time').matches(/^\d{2}:\d{2}(:\d{2})?$/).withMessage('start_time must be in HH:MM format.'),
  body('end_time').matches(/^\d{2}:\d{2}(:\d{2})?$/).withMessage('end_time must be in HH:MM format.'),
  body('capacity').isInt({ min: 1 }).withMessage('capacity must be a positive integer.'),
];

const statusUpdateRules = [
  param('id').isInt({ min: 1 }).withMessage('Slot ID must be a positive integer.'),
  body('status')
    .isIn(['available', 'almost_full', 'full', 'closed'])
    .withMessage('status must be one of: available, almost_full, full, closed.'),
];

// GET /api/slots?date=YYYY-MM-DD&all=true
router.get('/', controller.getSlots);

// GET /api/slots/:id
router.get('/:id', controller.getSlot);

// POST /api/slots  (staff-only, no auth in Module 1)
router.post('/', requireAdminAccess, slotCreateRules, controller.createSlot);

// PATCH /api/slots/:id/status
router.patch('/:id/status', requireAdminAccess, statusUpdateRules, controller.updateSlotStatus);

module.exports = router;
