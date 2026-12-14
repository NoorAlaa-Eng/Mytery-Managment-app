const express = require('express');
const healthRoutes = require('./health.routes');
const dashboardRoutes = require('./dashboard.routes');
const brandRoutes = require('../modules/brands/brands.routes');
const branchRoutes = require('../modules/branches/branches.routes');
const campaignRoutes = require('../modules/campaigns/campaigns.routes');
const shopperRoutes = require('../modules/shoppers/shoppers.routes');
const assignmentRoutes = require('../modules/assignments/assignments.routes');
const visitRoutes = require('../modules/visits/visits.routes');
const reviewRoutes = require('../modules/reviews/reviews.routes');
const paymentRoutes = require('../modules/payments/payments.routes');
const invoiceRoutes = require('../modules/billing/invoices.routes');
const clientPaymentRoutes = require('../modules/billing/client-payments.routes');
const financialReportRoutes = require('../modules/billing/financials.routes');
const { employeesRouter, criteriaRouter } = require('../modules/catalog/catalog.routes');
const authRoutes = require('../modules/auth/auth.routes');
const { requireAuth } = require('../middleware/auth');
const { csrfProtection } = require('../middleware/csrf');

const router = express.Router();

// Public: health is the only unauthenticated business-adjacent endpoint.
router.use('/health', healthRoutes);

// The auth router applies its own middleware per route (login/activation/reset are
// public, everything else is session protected).
router.use('/auth', authRoutes);

// Every business router requires an authenticated session before any route handler or
// permission check runs, and every state-changing call needs the CSRF token. Deny by
// default: an unlisted endpoint is never anonymous.
router.use('/dashboard', requireAuth, csrfProtection, dashboardRoutes);
router.use('/brands', requireAuth, csrfProtection, brandRoutes);
router.use('/branches', requireAuth, csrfProtection, branchRoutes);
router.use('/campaigns', requireAuth, csrfProtection, campaignRoutes);
router.use('/shoppers', requireAuth, csrfProtection, shopperRoutes);
router.use('/assignments', requireAuth, csrfProtection, assignmentRoutes);
router.use('/visits', requireAuth, csrfProtection, visitRoutes);
router.use('/reviews', requireAuth, csrfProtection, reviewRoutes);
router.use('/payments', requireAuth, csrfProtection, paymentRoutes);
router.use('/invoices', requireAuth, csrfProtection, invoiceRoutes);
router.use('/client-payments', requireAuth, csrfProtection, clientPaymentRoutes);
router.use('/financials', requireAuth, csrfProtection, financialReportRoutes);
router.use('/employees', requireAuth, csrfProtection, employeesRouter);
router.use('/criteria', requireAuth, csrfProtection, criteriaRouter);

module.exports = router;
