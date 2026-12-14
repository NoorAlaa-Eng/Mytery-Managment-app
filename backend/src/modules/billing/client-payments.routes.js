const express = require('express');
const controller = require('./client-payments.controller');
const { requirePermission } = require('../../middleware/authorize');
const { auditMutation } = require('../../middleware/audit');

const router = express.Router();

router.get('/', requirePermission('client_payments', 'read'), controller.list);
router.get('/open-invoices', requirePermission('client_payments', 'read'), controller.openInvoices);
router.post(
  '/',
  requirePermission('client_payments', 'record'),
  auditMutation({ resource: 'client_payments', action: 'record', idKey: 'clientPaymentId' }),
  controller.create
);
router.get('/:id', requirePermission('client_payments', 'read'), controller.detail);

module.exports = router;
