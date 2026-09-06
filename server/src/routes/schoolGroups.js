'use strict';

const { Router } = require('express');
const { body } = require('express-validator');
const controller = require('../controllers/schoolGroupController');

const router = Router();

const schoolGroupRules = [
  body('coordinator_name').trim().notEmpty().withMessage('Coordinator name is required.'),
  body('school_name').trim().notEmpty().withMessage('School name is required.'),
  body('school_email').isEmail().withMessage('A valid school email is required.').normalizeEmail(),
  body('school_phone')
    .matches(/^[6-9]\d{9}$/)
    .withMessage('School phone must be a valid 10-digit Indian mobile number.'),
  body('city').trim().notEmpty().withMessage('City is required.'),
  body('student_count')
    .isInt({ min: 1 })
    .withMessage('Student count must be at least 1.'),
  body('staff_count')
    .isInt({ min: 1 })
    .withMessage('Staff/teacher count must be at least 1.'),
  body('slot_id').isInt({ min: 1 }).withMessage('A valid slot must be selected.'),
  body('notes').optional().isString().trim(),
];

// POST /api/school-groups
router.post('/', schoolGroupRules, controller.registerSchoolGroup);

module.exports = router;
