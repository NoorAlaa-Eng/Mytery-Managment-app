const express = require('express');
const controller = require('./payments.controller');
const { requirePermission } = require('../../middleware/authorize');
const { auditMutation } = require('../../middleware/audit');

const router = express.Router();

router.get('/', requirePermission('payments', 'read'), controller.list);
router.post(
  '/',
  requirePermission('payments', 'record'),
  auditMutation({ resource: 'payments', action: 'record', idKey: 'paymentId' }),
  controller.create
);
router.get('/assignments/:id/summary', requirePermission('payments', 'read'), controller.assignmentSummary);
router.get('/:id', requirePermission('payments', 'read'), controller.detail);
router.patch(
  '/:id',
  requirePermission('payments', 'update'),
  auditMutation({ resource: 'payments', action: 'update', idKey: 'paymentId' }),
  controller.update
);

module.exports = router;
