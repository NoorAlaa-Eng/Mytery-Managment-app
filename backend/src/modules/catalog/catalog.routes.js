const express = require('express');
const controller = require('./catalog.controller');
const { requirePermission } = require('../../middleware/authorize');
const { auditMutation } = require('../../middleware/audit');

const employeesRouter = express.Router();
employeesRouter.get('/', requirePermission('employees', 'read'), controller.employees);
employeesRouter.post(
  '/',
  requirePermission('employees', 'manage'),
  auditMutation({ resource: 'employees', action: 'create', idKey: 'employeeId' }),
  controller.createEmployee
);
employeesRouter.patch(
  '/:id',
  requirePermission('employees', 'manage'),
  auditMutation({ resource: 'employees', action: 'update' }),
  controller.updateEmployee
);
employeesRouter.post(
  '/:id/account-link',
  requirePermission('employees', 'manage'),
  auditMutation({ resource: 'employee_accounts', action: 'invite' }),
  controller.issueAccountLink
);
employeesRouter.patch(
  '/:id/account',
  requirePermission('employees', 'manage'),
  auditMutation({ resource: 'employee_accounts', action: 'status' }),
  controller.setAccountStatus
);

const criteriaRouter = express.Router();
criteriaRouter.get('/', requirePermission('criteria', 'read'), controller.criteria);
criteriaRouter.post(
  '/',
  requirePermission('criteria', 'create'),
  auditMutation({ resource: 'criteria', action: 'create', idKey: 'criterionId' }),
  controller.createCriterion
);
criteriaRouter.patch(
  '/:id',
  requirePermission('criteria', 'update'),
  auditMutation({ resource: 'criteria', action: 'update', idKey: 'criterionId' }),
  controller.updateCriterion
);

module.exports = { employeesRouter, criteriaRouter };
