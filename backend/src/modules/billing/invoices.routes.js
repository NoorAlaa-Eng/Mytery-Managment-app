const express = require('express');
const controller = require('./invoices.controller');
const { requirePermission } = require('../../middleware/authorize');
const { auditMutation } = require('../../middleware/audit');

const router = express.Router();

router.get('/', requirePermission('invoices', 'read'), controller.list);
router.post(
  '/',
  requirePermission('invoices', 'create'),
  auditMutation({ resource: 'client_invoices', action: 'create', idKey: 'invoiceId' }),
  controller.create
);
router.get('/:id', requirePermission('invoices', 'read'), controller.detail);
router.patch(
  '/:id',
  requirePermission('invoices', 'update'),
  auditMutation({ resource: 'client_invoices', action: 'update' }),
  controller.update
);
router.post(
  '/:id/issue',
  requirePermission('invoices', 'issue'),
  auditMutation({ resource: 'client_invoices', action: 'issue' }),
  controller.issue
);
router.post(
  '/:id/void',
  requirePermission('invoices', 'void'),
  auditMutation({ resource: 'client_invoices', action: 'void' }),
  controller.voidInvoice
);

module.exports = router;
