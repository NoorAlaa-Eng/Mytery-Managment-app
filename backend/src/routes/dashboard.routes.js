const express = require('express');
const { getDashboardSummary } = require('../controllers/dashboard.controller');
const { requirePermission } = require('../middleware/authorize');

const router = express.Router();

router.get('/summary', requirePermission('dashboard', 'read'), getDashboardSummary);

module.exports = router;
