'use strict';

const { Router } = require('express');
const controller = require('../controllers/authController');
const { requireClerkAuth } = require('../middleware/auth');

const router = Router();

router.get('/me', requireClerkAuth, controller.getCurrentUser);

module.exports = router;
