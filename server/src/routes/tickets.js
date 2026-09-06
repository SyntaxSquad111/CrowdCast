'use strict';

const { Router } = require('express');
const controller = require('../controllers/ticketController');

const router = Router();

// GET /api/tickets/:confirmationCode
// Integration point for Module 2 (Entry Verification)
router.get('/:confirmationCode', controller.getTicket);

module.exports = router;
