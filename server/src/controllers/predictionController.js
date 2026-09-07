'use strict';

const { validationResult } = require('express-validator');
const slotPredictionService = require('../services/slotPredictionService');
const { asyncHandler } = require('../utils/asyncHandler');

const getSlotPrediction = asyncHandler(async (req, res) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({ success: false, errors: errors.array() });
  }

  const prediction = await slotPredictionService.getSlotPrediction(req.params.slotId);
  res.json({ success: true, data: prediction });
});

module.exports = { getSlotPrediction };
