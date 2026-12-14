const express = require('express');
const controller = require('./visits.controller');
const { requirePermission } = require('../../middleware/authorize');
const { auditMutation } = require('../../middleware/audit');

const router = express.Router();

router.get('/', requirePermission('visits', 'read'), controller.list);
router.post(
  '/',
  requirePermission('visits', 'create'),
  auditMutation({ resource: 'visits', action: 'create', idKey: 'visitId' }),
  controller.create
);
router.get('/:id', requirePermission('visits', 'read'), controller.detail);
router.patch(
  '/:id',
  requirePermission('visits', 'update'),
  auditMutation({ resource: 'visits', action: 'update', idKey: 'visitId' }),
  controller.update
);
router.put(
  '/:id/responses',
  requirePermission('visit_responses', 'save'),
  auditMutation({ resource: 'visit_responses', action: 'save' }),
  controller.saveResponses
);
router.post(
  '/:id/submit',
  requirePermission('visits', 'submit'),
  auditMutation({ resource: 'visits', action: 'submit', idKey: 'visitId' }),
  controller.submit
);

module.exports = router;
