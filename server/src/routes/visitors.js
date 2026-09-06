'use strict';

const { Router } = require('express');
const { body } = require('express-validator');
const controller = require('../controllers/visitorController');

const router = Router();

const visitorRegisterRules = [
  body('full_name').trim().notEmpty().withMessage('Full name is required.'),
  body('email').isEmail().withMessage('A valid email address is required.').normalizeEmail(),
  body('mobile')
    .matches(/^[6-9]\d{9}$/)
    .withMessage('Mobile number must be a valid 10-digit Indian mobile number.'),
  body('age_group')
    .optional()
    .isIn(['child', 'adult', 'senior'])
    .withMessage('age_group must be child, adult, or senior.'),
  body('city').trim().notEmpty().withMessage('City is required.'),
  body('slot_id').isInt({ min: 1 }).withMessage('A valid slot must be selected.'),
  body('visitor_count')
    .isInt({ min: 1, max: 50 })
    .withMessage('Visitor count must be between 1 and 50.'),
  body('visitor_count').custom((val, { req }) => {
    const date = req.body.visit_date; // Optional: date validated below
    return true;
  }),
];

// POST /api/visitors
router.post('/', visitorRegisterRules, controller.registerVisitor);

module.exports = router;
