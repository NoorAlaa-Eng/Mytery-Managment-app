-- =============================================================================
-- Mystery Shopper Management System - compact demonstration data check
--
-- Read-only. Run after loading the compact seed or snapshot:
--   cmd /c "mysql -u mystery_app -h 127.0.0.1 -p mystery_shopper_db < database\tests\02_verify_demo_data.sql"
--
-- The last row must report OVERALL = PASS. The demonstration is "as of"
-- 2026-12-12.
-- =============================================================================

SET @today := '2026-12-12';

WITH checks AS (
  SELECT '2 brands' AS check_name,
         IF(COUNT(*) = 2, 'PASS', 'FAIL') AS result
  FROM brands

  UNION ALL
  SELECT '3 branches', IF(COUNT(*) = 3, 'PASS', 'FAIL') FROM branches
  UNION ALL
  SELECT '5 employees', IF(COUNT(*) = 5, 'PASS', 'FAIL') FROM employees
  UNION ALL
  SELECT '5 shoppers', IF(COUNT(*) = 5, 'PASS', 'FAIL') FROM shoppers
  UNION ALL
  SELECT '7 criteria', IF(COUNT(*) = 7, 'PASS', 'FAIL') FROM evaluationcriteria
  UNION ALL
  SELECT '3 campaigns', IF(COUNT(*) = 3, 'PASS', 'FAIL') FROM campaigns
  UNION ALL
  SELECT '4 campaign branches', IF(COUNT(*) = 4, 'PASS', 'FAIL') FROM campaignbranches
  UNION ALL
  SELECT '11 campaign criteria', IF(COUNT(*) = 11, 'PASS', 'FAIL') FROM campaigncriteria
  UNION ALL
  SELECT '5 assignments', IF(COUNT(*) = 5, 'PASS', 'FAIL') FROM assignments
  UNION ALL
  SELECT '5 visits', IF(COUNT(*) = 5, 'PASS', 'FAIL') FROM visits
  UNION ALL
  SELECT '24 visit responses', IF(COUNT(*) = 24, 'PASS', 'FAIL') FROM visitresponses
  UNION ALL
  SELECT '4 reviews', IF(COUNT(*) = 4, 'PASS', 'FAIL') FROM reportreviews
  UNION ALL
  SELECT '3 shopper payments', IF(COUNT(*) = 3, 'PASS', 'FAIL') FROM payments
  UNION ALL
  SELECT '2 client invoices', IF(COUNT(*) = 2, 'PASS', 'FAIL') FROM clientinvoices
  UNION ALL
  SELECT '2 invoice items', IF(COUNT(*) = 2, 'PASS', 'FAIL') FROM clientinvoiceitems
  UNION ALL
  SELECT '1 client payment', IF(COUNT(*) = 1, 'PASS', 'FAIL') FROM clientpayments
  UNION ALL
  SELECT '1 allocation', IF(COUNT(*) = 1, 'PASS', 'FAIL') FROM clientpaymentallocations

  UNION ALL
  SELECT 'one active, one completed, one draft campaign',
         IF(SUM(status = 'active') = 1 AND SUM(status = 'completed') = 1 AND SUM(status = 'draft') = 1,
            'PASS', 'FAIL')
  FROM campaigns

  UNION ALL
  SELECT 'every campaign weight totals 100',
         IF(NOT EXISTS (
           SELECT 1 FROM campaigns c
           JOIN campaigncriteria cc ON cc.campaign_id = c.campaign_id
           GROUP BY c.campaign_id
           HAVING SUM(cc.weight) <> 100
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'campaign branches belong to the campaign brand',
         IF(NOT EXISTS (
           SELECT 1 FROM campaignbranches cb
           JOIN campaigns c ON c.campaign_id = cb.campaign_id
           JOIN branches b ON b.branch_id = cb.branch_id
           WHERE b.brand_id <> c.brand_id
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'every completed assignment has only approved visits',
         IF(NOT EXISTS (
           SELECT 1
           FROM assignments a
           LEFT JOIN visits v ON v.assignment_id = a.assignment_id
           LEFT JOIN reportreviews r ON r.visit_id = v.visit_id
           LEFT JOIN reportreviews newer
             ON newer.visit_id = v.visit_id AND newer.review_round > r.review_round
           WHERE a.status = 'completed'
             AND (v.visit_id IS NULL OR r.review_id IS NULL OR r.decision <> 'approved'
                  OR newer.review_id IS NOT NULL)
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'paid shopper payments are only on fully approved assignments',
         IF(NOT EXISTS (
           SELECT 1
           FROM payments p
           JOIN assignments a ON a.assignment_id = p.assignment_id
           LEFT JOIN visits v ON v.assignment_id = a.assignment_id
           LEFT JOIN reportreviews r ON r.visit_id = v.visit_id
           LEFT JOIN reportreviews newer
             ON newer.visit_id = v.visit_id AND newer.review_round > r.review_round
           WHERE p.payment_status = 'paid'
             AND (a.status <> 'completed' OR v.visit_id IS NULL OR r.review_id IS NULL
                  OR r.decision <> 'approved' OR newer.review_id IS NOT NULL)
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'no assignment is paid above its fee',
         IF(NOT EXISTS (
           SELECT 1
           FROM assignments a
           JOIN (SELECT assignment_id, SUM(amount) AS paid FROM payments GROUP BY assignment_id) p
             ON p.assignment_id = a.assignment_id
           WHERE p.paid > a.fee_amount
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'submitted visits answered every required criterion',
         IF(NOT EXISTS (
           SELECT 1
           FROM visits v
           JOIN assignments a ON a.assignment_id = v.assignment_id
           JOIN campaignbranches cb ON cb.campaign_branch_id = a.campaign_branch_id
           JOIN campaigncriteria cc
             ON cc.campaign_id = cb.campaign_id AND cc.is_required = 1
           LEFT JOIN visitresponses vr
             ON vr.visit_id = v.visit_id AND vr.campaign_criterion_id = cc.campaign_criterion_id
           WHERE v.submitted_at IS NOT NULL AND vr.response_id IS NULL
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'visit dates stay inside the assignment window',
         IF(NOT EXISTS (
           SELECT 1 FROM visits v
           JOIN assignments a ON a.assignment_id = v.assignment_id
           WHERE v.visit_date < a.assigned_date OR v.visit_date > a.deadline
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'reviews follow their visit submission',
         IF(NOT EXISTS (
           SELECT 1 FROM reportreviews r
           JOIN visits v ON v.visit_id = r.visit_id
           WHERE r.reviewed_at < v.submitted_at
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'all review decisions were made by the reviewer role',
         IF(NOT EXISTS (
           SELECT 1 FROM reportreviews r
           JOIN employees e ON e.employee_id = r.reviewer_id
           WHERE e.role <> 'reviewer'
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'invoice item line totals are correct',
         IF(NOT EXISTS (
           SELECT 1 FROM clientinvoiceitems
           WHERE line_total <> ROUND(quantity * unit_price, 2)
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'invoice balance view matches invoice total minus paid',
         IF(NOT EXISTS (
           SELECT 1 FROM vw_client_invoice_balances
           WHERE invoice_balance <> invoice_total - paid_total
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'expected invoice balances',
         IF(COUNT(*) = 2, 'PASS', 'FAIL')
  FROM vw_client_invoice_balances
  WHERE (invoice_number = 'INV-2026-0001' AND invoice_balance = 1500.00)
     OR (invoice_number = 'INV-2026-0002' AND invoice_balance = 1800.00)

  UNION ALL
  SELECT 'every client payment is fully allocated',
         IF(NOT EXISTS (
           SELECT 1 FROM clientpayments p
           WHERE COALESCE((
             SELECT SUM(a.allocated_amount) FROM clientpaymentallocations a
             WHERE a.client_payment_id = p.client_payment_id
           ), 0) <> p.amount
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'client payments are not over-allocated',
         IF(NOT EXISTS (
           SELECT 1 FROM clientpayments p
           WHERE COALESCE((
             SELECT SUM(a.allocated_amount) FROM clientpaymentallocations a
             WHERE a.client_payment_id = p.client_payment_id
           ), 0) > p.amount
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'allocations stay inside one brand',
         IF(NOT EXISTS (
           SELECT 1 FROM clientpaymentallocations a
           JOIN clientinvoices i ON i.invoice_id = a.invoice_id
           JOIN clientpayments p ON p.client_payment_id = a.client_payment_id
           WHERE a.brand_id <> i.brand_id OR a.brand_id <> p.brand_id
         ), 'PASS', 'FAIL')

  UNION ALL
  SELECT 'all four client-billing tables are populated',
         IF((SELECT COUNT(*) FROM clientinvoices) > 0
            AND (SELECT COUNT(*) FROM clientinvoiceitems) > 0
            AND (SELECT COUNT(*) FROM clientpayments) > 0
            AND (SELECT COUNT(*) FROM clientpaymentallocations) > 0,
            'PASS', 'FAIL')

  UNION ALL
  SELECT 'dashboard open assignments = 2',
         IF(COUNT(*) = 2, 'PASS', 'FAIL')
  FROM assignments WHERE status IN ('assigned', 'in_progress')

  UNION ALL
  SELECT 'dashboard overdue assignments = 1',
         IF(COUNT(*) = 1, 'PASS', 'FAIL')
  FROM assignments
  WHERE status IN ('assigned', 'in_progress') AND deadline < @today

  UNION ALL
  SELECT 'dashboard visits awaiting review = 1',
         IF(COUNT(*) = 1, 'PASS', 'FAIL')
  FROM visits v
  WHERE v.submitted_at IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM reportreviews r WHERE r.visit_id = v.visit_id)

  UNION ALL
  SELECT 'dashboard corrections required = 1',
         IF(COUNT(*) = 1, 'PASS', 'FAIL')
  FROM (
    SELECT v.visit_id, r.decision
    FROM visits v
    JOIN reportreviews r ON r.visit_id = v.visit_id
    LEFT JOIN reportreviews newer
      ON newer.visit_id = r.visit_id AND newer.review_round > r.review_round
    WHERE newer.review_id IS NULL
  ) latest
  WHERE latest.decision = 'correction_required'

  UNION ALL
  SELECT 'paid total = 2100 and pending total = 1000',
         IF(SUM(CASE WHEN payment_status = 'paid' THEN amount ELSE 0 END) = 2100.00
            AND SUM(CASE WHEN payment_status = 'pending' THEN amount ELSE 0 END) = 1000.00,
            'PASS', 'FAIL')
  FROM payments
)

SELECT check_name, result FROM checks
UNION ALL
SELECT 'OVERALL', IF(SUM(result = 'FAIL') = 0, 'PASS', 'FAIL') FROM checks;
