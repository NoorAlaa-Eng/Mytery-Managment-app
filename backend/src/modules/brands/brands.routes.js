const express = require('express');
const controller = require('./brands.controller');
const { requirePermission } = require('../../middleware/authorize');
const { auditMutation } = require('../../middleware/audit');

const router = express.Router();

router.get('/', requirePermission('brands', 'read'), controller.list);
router.post(
  '/',
  requirePermission('brands', 'create'),
  auditMutation({ resource: 'brands', action: 'create', idKey: 'brandId' }),
  controller.create
);
router.get('/:id', requirePermission('brands', 'read'), controller.detail);
router.patch(
  '/:id',
  requirePermission('brands', 'update'),
  auditMutation({ resource: 'brands', action: 'update', idKey: 'brandId' }),
  controller.update
);

module.exports = router;
