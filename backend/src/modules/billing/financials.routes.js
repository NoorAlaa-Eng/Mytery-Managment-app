const express = require('express');
const controller = require('./financials.controller');
const { requirePermission } = require('../../middleware/authorize');

const router = express.Router();

router.get('/overview', requirePermission('financial_reports', 'read'), controller.overview);
router.get('/receivables', requirePermission('financial_reports', 'read'), controller.receivables);
router.get('/campaigns', requirePermission('financial_reports', 'read'), controller.campaigns);
router.get('/revenue', requirePermission('financial_reports', 'read'), controller.revenue);
router.get('/clients', requirePermission('invoices', 'read'), controller.clients);

module.exports = router;
