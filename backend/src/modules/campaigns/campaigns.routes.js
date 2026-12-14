const express = require('express');
const controller = require('./campaigns.controller');
const { requirePermission } = require('../../middleware/authorize');
const { auditMutation } = require('../../middleware/audit');

const router = express.Router();

router.get('/', requirePermission('campaigns', 'read'), controller.list);
router.post(
  '/',
  requirePermission('campaigns', 'create'),
  auditMutation({ resource: 'campaigns', action: 'create', idKey: 'campaignId' }),
  controller.create
);
router.get('/:id', requirePermission('campaigns', 'read'), controller.detail);
router.patch(
  '/:id',
  requirePermission('campaigns', 'update'),
  auditMutation({ resource: 'campaigns', action: 'update', idKey: 'campaignId' }),
  controller.update
);
router.post(
  '/:id/branches',
  requirePermission('campaign_branches', 'create'),
  auditMutation({ resource: 'campaign_branches', action: 'create', idKey: 'campaignBranchId' }),
  controller.addBranch
);
router.patch(
  '/:id/branches/:campaignBranchId',
  requirePermission('campaign_branches', 'update'),
  auditMutation({ resource: 'campaign_branches', action: 'update', idKey: 'campaignBranchId' }),
  controller.updateBranch
);
router.delete(
  '/:id/branches/:campaignBranchId',
  requirePermission('campaign_branches', 'delete'),
  auditMutation({ resource: 'campaign_branches', action: 'delete' }),
  controller.removeBranch
);
router.put(
  '/:id/criteria',
  requirePermission('campaign_criteria', 'update'),
  auditMutation({ resource: 'campaign_criteria', action: 'update' }),
  controller.setCriteria
);

module.exports = router;
