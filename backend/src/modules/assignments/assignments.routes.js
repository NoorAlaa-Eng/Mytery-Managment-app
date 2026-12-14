const express = require('express');
const controller = require('./assignments.controller');
const { requirePermission } = require('../../middleware/authorize');
const { auditMutation } = require('../../middleware/audit');

const router = express.Router();

router.get('/', requirePermission('assignments', 'read'), controller.list);
router.post(
  '/',
  requirePermission('assignments', 'create'),
  auditMutation({ resource: 'assignments', action: 'create', idKey: 'assignmentId' }),
  controller.create
);
router.get('/:id', requirePermission('assignments', 'read'), controller.detail);
router.patch(
  '/:id',
  requirePermission('assignments', 'update'),
  auditMutation({ resource: 'assignments', action: 'update', idKey: 'assignmentId' }),
  controller.update
);

module.exports = router;
