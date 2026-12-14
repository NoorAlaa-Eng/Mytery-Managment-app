const express = require('express');
const controller = require('./branches.controller');
const { requirePermission } = require('../../middleware/authorize');
const { auditMutation } = require('../../middleware/audit');

const router = express.Router();

router.get('/', requirePermission('branches', 'read'), controller.list);
router.post(
  '/',
  requirePermission('branches', 'create'),
  auditMutation({ resource: 'branches', action: 'create', idKey: 'branchId' }),
  controller.create
);
router.get('/:id', requirePermission('branches', 'read'), controller.detail);
router.patch(
  '/:id',
  requirePermission('branches', 'update'),
  auditMutation({ resource: 'branches', action: 'update', idKey: 'branchId' }),
  controller.update
);

module.exports = router;
