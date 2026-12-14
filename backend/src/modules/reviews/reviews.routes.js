const express = require('express');
const controller = require('./reviews.controller');
const { requirePermission } = require('../../middleware/authorize');
const { auditMutation } = require('../../middleware/audit');

const router = express.Router();

router.get('/queue', requirePermission('reviews', 'read'), controller.queue);
router.get('/', requirePermission('reviews', 'read'), controller.list);
router.get('/visits/:id', requirePermission('reviews', 'read'), controller.visitHistory);
router.post(
  '/',
  requirePermission('reviews', 'decide'),
  auditMutation({ resource: 'reviews', action: 'decide', idKey: 'reviewId' }),
  controller.create
);

module.exports = router;
