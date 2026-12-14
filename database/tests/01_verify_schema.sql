-- =============================================================================
-- Mystery Shopper Management System - compact schema smoke test
--
-- Read-only. Run as the application account after 00_master_install.sql:
--   cmd /c "mysql -u mystery_app -h 127.0.0.1 -p mystery_shopper_db < database\tests\01_verify_schema.sql"
--
-- The last row must report OVERALL = PASS.
-- =============================================================================

SET @db := DATABASE();

WITH checks AS (
  SELECT '21 base tables' AS check_name,
         IF(COUNT(*) = 21, 'PASS', 'FAIL') AS result
  FROM information_schema.tables
  WHERE table_schema = @db AND table_type = 'BASE TABLE'

  UNION ALL
  SELECT 'all expected tables present',
         IF(COUNT(*) = 21, 'PASS', 'FAIL')
  FROM information_schema.tables
  WHERE table_schema = @db
    AND table_name IN (
      'Brands', 'Branches', 'Shoppers', 'Employees', 'EvaluationCriteria',
      'Campaigns', 'CampaignBranches', 'CampaignCriteria', 'Assignments',
      'Visits', 'VisitResponses', 'ReportReviews', 'Payments',
      'employee_accounts', 'sessions', 'password_reset_tokens', 'audit_logs',
      'ClientInvoices', 'ClientInvoiceItems', 'ClientPayments',
      'ClientPaymentAllocations'
    )

  UNION ALL
  SELECT '8 financial views',
         IF(COUNT(*) = 8, 'PASS', 'FAIL')
  FROM information_schema.views
  WHERE table_schema = @db

  UNION ALL
  SELECT 'all expected views present',
         IF(COUNT(*) = 8, 'PASS', 'FAIL')
  FROM information_schema.views
  WHERE table_schema = @db
    AND table_name IN (
      'vw_client_invoice_totals', 'vw_client_invoice_payments',
      'vw_client_invoice_balances', 'vw_brand_receivables',
      'vw_campaign_revenue', 'vw_campaign_shopper_costs',
      'vw_campaign_shopper_payments', 'vw_campaign_financials'
    )

  UNION ALL
  SELECT 'every table has a primary key',
         IF(COUNT(*) = 21, 'PASS', 'FAIL')
  FROM information_schema.table_constraints
  WHERE table_schema = @db AND constraint_type = 'PRIMARY KEY'

  UNION ALL
  SELECT '27 foreign keys',
         IF(COUNT(*) = 27, 'PASS', 'FAIL')
  FROM information_schema.table_constraints
  WHERE table_schema = @db AND constraint_type = 'FOREIGN KEY'

  UNION ALL
  SELECT '16 unique constraints',
         IF(COUNT(*) = 16, 'PASS', 'FAIL')
  FROM information_schema.table_constraints
  WHERE table_schema = @db AND constraint_type = 'UNIQUE'

  UNION ALL
  SELECT '41 check constraints',
         IF(COUNT(*) = 41, 'PASS', 'FAIL')
  FROM information_schema.table_constraints
  WHERE table_schema = @db AND constraint_type = 'CHECK'

  UNION ALL
  SELECT 'core unique keys present',
         IF(COUNT(*) = 5, 'PASS', 'FAIL')
  FROM information_schema.table_constraints
  WHERE table_schema = @db
    AND constraint_type = 'UNIQUE'
    AND constraint_name IN (
      'uq_employees_email',
      'uq_assignments_campaign_branch_shopper',
      'uq_visits_assignment_visit_number',
      'uq_client_invoices_number',
      'uq_client_payments_reference'
    )

  UNION ALL
  SELECT 'core foreign keys present',
         IF(COUNT(*) = 5, 'PASS', 'FAIL')
  FROM information_schema.table_constraints
  WHERE table_schema = @db
    AND constraint_type = 'FOREIGN KEY'
    AND constraint_name IN (
      'fk_assignments_campaign_branch',
      'fk_visits_assignment',
      'fk_reportreviews_visit',
      'fk_client_payment_allocations_invoice',
      'fk_client_payment_allocations_payment'
    )

  UNION ALL
  SELECT 'audit log has no update/delete grant for the app user',
         IF(CURRENT_USER() NOT LIKE 'mystery_app@%' OR COUNT(*) = 0, 'PASS', 'FAIL')
  FROM information_schema.table_privileges
  WHERE table_schema = @db
    AND table_name = 'audit_logs'
    AND privilege_type IN ('UPDATE', 'DELETE')
    AND grantee = CONCAT(
      '''', SUBSTRING_INDEX(CURRENT_USER(), '@', 1),
      '''@''', SUBSTRING_INDEX(CURRENT_USER(), '@', -1), ''''
    )
)

SELECT check_name, result FROM checks
UNION ALL
SELECT 'OVERALL', IF(SUM(result = 'FAIL') = 0, 'PASS', 'FAIL') FROM checks;
