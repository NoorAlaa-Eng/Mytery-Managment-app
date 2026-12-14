const express = require('express');
const controller = require('./shoppers.controller');
const { requirePermission } = require('../../middleware/authorize');
const { auditMutation } = require('../../middleware/audit');

const router = express.Router();

router.get('/', requirePermission('shoppers', 'read'), controller.list);
router.post(
  '/',
  requirePermission('shoppers', 'create'),
  auditMutation({ resource: 'shoppers', action: 'create', idKey: 'shopperId' }),
  controller.create
);
router.get('/:id', requirePermission('shoppers', 'read'), controller.detail);
router.patch(
  '/:id',
  requirePermission('shoppers', 'update'),
  auditMutation({ resource: 'shoppers', action: 'update', idKey: 'shopperId' }),
  controller.update
);

module.exports = router;
