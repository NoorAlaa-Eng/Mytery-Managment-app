-- Mystery Shopper Management System - master install
-- Replace CHANGE_ME_BEFORE_USE with the application password before running.

-- 1. Database and business tables (13)

CREATE DATABASE IF NOT EXISTS mystery_shopper_db
    CHARACTER SET utf8mb4
    COLLATE utf8mb4_0900_ai_ci;

USE mystery_shopper_db;

CREATE TABLE IF NOT EXISTS Brands (
    brand_id      INT UNSIGNED NOT NULL AUTO_INCREMENT,
    brand_name    VARCHAR(150) NOT NULL,
    industry_type VARCHAR(100) NULL,
    contact_name  VARCHAR(150) NULL,
    contact_email VARCHAR(254) NULL,
    contact_phone VARCHAR(30)  NULL,
    status        VARCHAR(20) NOT NULL DEFAULT 'active',

    CONSTRAINT pk_brands PRIMARY KEY (brand_id),
    CONSTRAINT chk_brands_status CHECK (status IN ('active', 'inactive'))
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Client brands that commission mystery-shopping campaigns';

CREATE TABLE IF NOT EXISTS Shoppers (
    shopper_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    full_name  VARCHAR(150) NOT NULL,
    phone      VARCHAR(30)  NOT NULL,
    email      VARCHAR(254) NULL,
    city       VARCHAR(100) NOT NULL,
    status     VARCHAR(20)  NOT NULL DEFAULT 'active',
    join_date  DATE NOT NULL,

    CONSTRAINT pk_shoppers PRIMARY KEY (shopper_id),
    CONSTRAINT uq_shoppers_email UNIQUE (email),
    CONSTRAINT chk_shoppers_status CHECK (status IN ('active', 'inactive'))
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Field shoppers who perform mystery-shopping visits';

CREATE TABLE IF NOT EXISTS Employees (
    employee_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    full_name   VARCHAR(150) NOT NULL,
    email       VARCHAR(254) NOT NULL,
    phone       VARCHAR(30)  NULL,
    role        VARCHAR(20)  NOT NULL,
    status      VARCHAR(20)  NOT NULL DEFAULT 'active',

    CONSTRAINT pk_employees PRIMARY KEY (employee_id),
    CONSTRAINT uq_employees_email UNIQUE (email),
    CONSTRAINT chk_employees_role
        CHECK (role IN ('admin', 'manager', 'campaign_manager', 'reviewer', 'finance')),
    CONSTRAINT chk_employees_status
        CHECK (status IN ('active', 'inactive'))
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Agency employees who manage campaigns, reviews and payments';

CREATE TABLE IF NOT EXISTS Branches (
    branch_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
    brand_id    INT UNSIGNED NOT NULL,
    branch_name VARCHAR(150) NOT NULL,
    city        VARCHAR(100) NOT NULL,
    address     VARCHAR(255) NOT NULL,
    status      VARCHAR(20) NOT NULL DEFAULT 'active',

    CONSTRAINT pk_branches PRIMARY KEY (branch_id),
    CONSTRAINT chk_branches_status CHECK (status IN ('active', 'inactive')),
    CONSTRAINT fk_branches_brand
        FOREIGN KEY (brand_id) REFERENCES Brands (brand_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Brand branches that can participate in campaigns';

CREATE TABLE IF NOT EXISTS Campaigns (
    campaign_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
    brand_id      INT UNSIGNED NOT NULL,
    campaign_name VARCHAR(150) NOT NULL,
    description   TEXT NULL,
    start_date    DATE NOT NULL,
    end_date      DATE NOT NULL,
    status        VARCHAR(20) NOT NULL DEFAULT 'draft',

    CONSTRAINT pk_campaigns PRIMARY KEY (campaign_id),
    CONSTRAINT chk_campaigns_status
        CHECK (status IN ('draft', 'active', 'completed', 'cancelled')),
    CONSTRAINT fk_campaigns_brand
        FOREIGN KEY (brand_id) REFERENCES Brands (brand_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_campaigns_date_range CHECK (end_date >= start_date)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Mystery-shopping campaigns, each owned by one brand';

CREATE TABLE IF NOT EXISTS CampaignBranches (
    campaign_branch_id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
    campaign_id           INT UNSIGNED NOT NULL,
    branch_id             INT UNSIGNED NOT NULL,
    planned_visit_count   INT UNSIGNED NOT NULL,
    scheduled_start_date  DATE NULL,
    scheduled_end_date    DATE NULL,

    CONSTRAINT pk_campaignbranches PRIMARY KEY (campaign_branch_id),
    CONSTRAINT uq_campaignbranches_campaign_branch UNIQUE (campaign_id, branch_id),
    CONSTRAINT fk_campaignbranches_campaign
        FOREIGN KEY (campaign_id) REFERENCES Campaigns (campaign_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT fk_campaignbranches_branch
        FOREIGN KEY (branch_id) REFERENCES Branches (branch_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_campaignbranches_planned_visit_count
        CHECK (planned_visit_count >= 1),
    CONSTRAINT chk_campaignbranches_dates
        CHECK (scheduled_start_date IS NULL
               OR scheduled_end_date IS NULL
               OR scheduled_end_date >= scheduled_start_date)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Branches participating in a campaign';

CREATE TABLE IF NOT EXISTS Assignments (
    assignment_id      INT UNSIGNED NOT NULL AUTO_INCREMENT,
    campaign_branch_id INT UNSIGNED NOT NULL,
    shopper_id         INT UNSIGNED NOT NULL,
    assigned_date      DATE NOT NULL,
    deadline           DATE NOT NULL,
    fee_amount         DECIMAL(12, 2) NOT NULL,
    status             VARCHAR(20) NOT NULL DEFAULT 'assigned',

    CONSTRAINT pk_assignments PRIMARY KEY (assignment_id),
    CONSTRAINT chk_assignments_status
        CHECK (status IN ('assigned', 'in_progress', 'completed', 'cancelled')),
    CONSTRAINT uq_assignments_campaign_branch_shopper
        UNIQUE (campaign_branch_id, shopper_id),
    CONSTRAINT fk_assignments_campaign_branch
        FOREIGN KEY (campaign_branch_id) REFERENCES CampaignBranches (campaign_branch_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT fk_assignments_shopper
        FOREIGN KEY (shopper_id) REFERENCES Shoppers (shopper_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_assignments_deadline CHECK (deadline >= assigned_date),
    CONSTRAINT chk_assignments_fee_amount CHECK (fee_amount >= 0)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Shopper assignments for campaign branches';

CREATE TABLE IF NOT EXISTS Visits (
    visit_id      INT UNSIGNED NOT NULL AUTO_INCREMENT,
    assignment_id INT UNSIGNED NOT NULL,
    visit_number  INT UNSIGNED NOT NULL,
    visit_date    DATE NOT NULL,
    submitted_at  DATETIME NULL,
    general_notes TEXT NULL,

    CONSTRAINT pk_visits PRIMARY KEY (visit_id),
    CONSTRAINT uq_visits_assignment_visit_number UNIQUE (assignment_id, visit_number),
    CONSTRAINT fk_visits_assignment
        FOREIGN KEY (assignment_id) REFERENCES Assignments (assignment_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_visits_visit_number CHECK (visit_number >= 1)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Visits recorded by shoppers under an assignment';

CREATE TABLE IF NOT EXISTS EvaluationCriteria (
    criterion_id  INT UNSIGNED NOT NULL AUTO_INCREMENT,
    criterion_name VARCHAR(150) NOT NULL,
    description   TEXT NULL,
    response_type VARCHAR(20) NOT NULL,
    max_score     DECIMAL(6, 2) NULL,
    status        VARCHAR(20) NOT NULL DEFAULT 'active',

    CONSTRAINT pk_evaluationcriteria PRIMARY KEY (criterion_id),
    CONSTRAINT chk_evaluationcriteria_response_type
        CHECK (response_type IN ('score', 'text', 'yes_no')),
    CONSTRAINT chk_evaluationcriteria_status
        CHECK (status IN ('active', 'inactive')),
    CONSTRAINT chk_evaluationcriteria_max_score CHECK (max_score IS NULL OR max_score > 0)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Reusable evaluation criteria library';

CREATE TABLE IF NOT EXISTS CampaignCriteria (
    campaign_criterion_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
    campaign_id           INT UNSIGNED NOT NULL,
    criterion_id          INT UNSIGNED NOT NULL,
    weight                DECIMAL(5, 2) NOT NULL,
    is_required           BOOLEAN NOT NULL,
    display_order         SMALLINT UNSIGNED NOT NULL DEFAULT 0,

    CONSTRAINT pk_campaigncriteria PRIMARY KEY (campaign_criterion_id),
    CONSTRAINT uq_campaigncriteria_campaign_criterion UNIQUE (campaign_id, criterion_id),
    CONSTRAINT fk_campaigncriteria_campaign
        FOREIGN KEY (campaign_id) REFERENCES Campaigns (campaign_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT fk_campaigncriteria_criterion
        FOREIGN KEY (criterion_id) REFERENCES EvaluationCriteria (criterion_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_campaigncriteria_weight CHECK (weight >= 0 AND weight <= 100)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Campaign-specific criteria selection with weights';

CREATE TABLE IF NOT EXISTS VisitResponses (
    response_id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
    visit_id             INT UNSIGNED NOT NULL,
    campaign_criterion_id INT UNSIGNED NOT NULL,
    score                DECIMAL(6, 2) NULL,
    answer_value         TEXT NULL,
    comments             TEXT NULL,

    CONSTRAINT pk_visitresponses PRIMARY KEY (response_id),
    CONSTRAINT uq_visitresponses_visit_criterion
        UNIQUE (visit_id, campaign_criterion_id),
    CONSTRAINT fk_visitresponses_visit
        FOREIGN KEY (visit_id) REFERENCES Visits (visit_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT fk_visitresponses_campaign_criterion
        FOREIGN KEY (campaign_criterion_id) REFERENCES CampaignCriteria (campaign_criterion_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_visitresponses_score CHECK (score IS NULL OR score >= 0)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Evaluation responses captured for a visit';

CREATE TABLE IF NOT EXISTS ReportReviews (
    review_id     INT UNSIGNED NOT NULL AUTO_INCREMENT,
    visit_id      INT UNSIGNED NOT NULL,
    reviewer_id   INT UNSIGNED NOT NULL,
    reviewed_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    decision      VARCHAR(30) NOT NULL,
    feedback      TEXT NULL,
    review_round  INT UNSIGNED NOT NULL,

    CONSTRAINT pk_reportreviews PRIMARY KEY (review_id),
    CONSTRAINT uq_reportreviews_visit_round UNIQUE (visit_id, review_round),
    CONSTRAINT fk_reportreviews_visit
        FOREIGN KEY (visit_id) REFERENCES Visits (visit_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT fk_reportreviews_reviewer
        FOREIGN KEY (reviewer_id) REFERENCES Employees (employee_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_reportreviews_decision
        CHECK (decision IN ('approved', 'rejected', 'correction_required')),
    CONSTRAINT chk_reportreviews_review_round CHECK (review_round >= 1)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Append-only review rounds for submitted visit reports';

CREATE TABLE IF NOT EXISTS Payments (
    payment_id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    assignment_id         INT UNSIGNED NOT NULL,
    amount                DECIMAL(12, 2) NOT NULL,
    payment_date          DATETIME NULL,
    payment_method        VARCHAR(30) NULL,
    payment_status        VARCHAR(20) NOT NULL DEFAULT 'pending',
    transaction_reference VARCHAR(100) NULL,

    CONSTRAINT pk_payments PRIMARY KEY (payment_id),
    CONSTRAINT fk_payments_assignment
        FOREIGN KEY (assignment_id) REFERENCES Assignments (assignment_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_payments_amount CHECK (amount > 0),
    CONSTRAINT chk_payments_status
        CHECK (payment_status IN ('pending', 'paid', 'failed', 'cancelled')),
    CONSTRAINT chk_payments_method
        CHECK (payment_method IS NULL
               OR payment_method IN ('cash', 'bank_transfer', 'mobile_wallet', 'other')),
    CONSTRAINT chk_payments_paid_details
        CHECK (payment_status <> 'paid'
               OR (payment_date IS NOT NULL
                   AND payment_method IS NOT NULL))
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Payments owed to shoppers for completed assignments';

-- 2. Authentication, session and audit tables (4)

CREATE TABLE IF NOT EXISTS employee_accounts (
    account_id        INT UNSIGNED    NOT NULL AUTO_INCREMENT,
    employee_id       INT UNSIGNED    NOT NULL,
    password_hash     VARCHAR(255)    NULL,
    status            VARCHAR(20)     NOT NULL DEFAULT 'invited',
    failed_login_count SMALLINT UNSIGNED NOT NULL DEFAULT 0,
    locked_until      DATETIME        NULL,
    last_login_at     DATETIME        NULL,
    password_updated_at DATETIME      NULL,
    created_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP
                                      ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (account_id),
    UNIQUE KEY uq_employee_accounts_employee (employee_id),
    KEY idx_employee_accounts_status (status),
    CONSTRAINT fk_employee_accounts_employee
        FOREIGN KEY (employee_id) REFERENCES Employees (employee_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_employee_accounts_status
        CHECK (status IN ('invited', 'active', 'disabled')),
    CONSTRAINT chk_employee_accounts_password_state
        CHECK (
            (status = 'active'   AND password_hash IS NOT NULL)
            OR (status = 'invited'  AND password_hash IS NULL)
            OR (status = 'disabled')
        )
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS sessions (
    session_id        BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    account_id        INT UNSIGNED    NOT NULL,
    token_hash        CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    csrf_token_hash   CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    created_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_used_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at        DATETIME        NOT NULL,
    revoked_at        DATETIME        NULL,
    ip_address        VARCHAR(45)     NULL,
    user_agent        VARCHAR(255)    NULL,
    PRIMARY KEY (session_id),
    UNIQUE KEY uq_sessions_token_hash (token_hash),
    KEY idx_sessions_account (account_id, revoked_at),
    KEY idx_sessions_expires (expires_at),
    CONSTRAINT fk_sessions_account
        FOREIGN KEY (account_id) REFERENCES employee_accounts (account_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    account_id        INT UNSIGNED    NOT NULL,
    purpose           VARCHAR(20)     NOT NULL,
    token_hash        CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    expires_at        DATETIME        NOT NULL,
    used_at           DATETIME        NULL,
    created_by_account_id INT UNSIGNED NULL,
    created_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (token_id),
    UNIQUE KEY uq_password_reset_tokens_hash (token_hash),
    KEY idx_password_reset_tokens_account (account_id, used_at),
    CONSTRAINT fk_password_reset_tokens_account
        FOREIGN KEY (account_id) REFERENCES employee_accounts (account_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT fk_password_reset_tokens_created_by
        FOREIGN KEY (created_by_account_id) REFERENCES employee_accounts (account_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_password_reset_tokens_purpose
        CHECK (purpose IN ('activation', 'reset'))
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
    audit_id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    actor_account_id  INT UNSIGNED    NULL,
    actor_role        VARCHAR(20)     NULL,
    action            VARCHAR(60)     NOT NULL,
    resource          VARCHAR(60)     NOT NULL,
    resource_id       VARCHAR(64)     NULL,
    outcome           VARCHAR(20)     NOT NULL,
    is_emergency      BOOLEAN         NOT NULL DEFAULT FALSE,
    reason            VARCHAR(500)    NULL,
    ip_address        VARCHAR(45)     NULL,
    user_agent        VARCHAR(255)    NULL,
    created_at        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (audit_id),
    KEY idx_audit_logs_actor (actor_account_id, created_at),
    KEY idx_audit_logs_resource (resource, resource_id),
    KEY idx_audit_logs_action (action, created_at),
    CONSTRAINT fk_audit_logs_actor
        FOREIGN KEY (actor_account_id) REFERENCES employee_accounts (account_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_audit_logs_outcome
        CHECK (outcome IN ('success', 'failure', 'denied')),
    CONSTRAINT chk_audit_logs_emergency_reason
        CHECK (is_emergency = FALSE OR reason IS NOT NULL)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci;

-- 3. Client-billing tables (4)

USE mystery_shopper_db;

CREATE TABLE IF NOT EXISTS ClientInvoices (
    invoice_id     INT UNSIGNED  NOT NULL AUTO_INCREMENT,
    brand_id       INT UNSIGNED  NOT NULL,
    invoice_number VARCHAR(30)   NOT NULL,
    issue_date     DATE          NULL,
    due_date       DATE          NULL,
    status         VARCHAR(20)   NOT NULL DEFAULT 'draft',
    currency_code  CHAR(3)       NOT NULL DEFAULT 'EGP',
    notes          VARCHAR(500)  NULL,
    created_by     INT UNSIGNED  NOT NULL,
    created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP
                                 ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT pk_client_invoices PRIMARY KEY (invoice_id),
    CONSTRAINT uq_client_invoices_number UNIQUE (invoice_number),
    CONSTRAINT uq_client_invoices_id_brand UNIQUE (invoice_id, brand_id),
    KEY idx_client_invoices_brand_status (brand_id, status),
    KEY idx_client_invoices_due (due_date, status),
    CONSTRAINT fk_client_invoices_brand
        FOREIGN KEY (brand_id) REFERENCES Brands (brand_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT fk_client_invoices_created_by
        FOREIGN KEY (created_by) REFERENCES Employees (employee_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_client_invoices_status
        CHECK (status IN ('draft', 'issued', 'void')),
    CONSTRAINT chk_client_invoices_currency
        CHECK (currency_code = 'EGP'),
    CONSTRAINT chk_client_invoices_dates
        CHECK (
            (status = 'draft' AND issue_date IS NULL AND due_date IS NULL)
            OR (status IN ('issued', 'void')
                AND issue_date IS NOT NULL
                AND due_date IS NOT NULL
                AND due_date >= issue_date)
        ),
    CONSTRAINT chk_client_invoices_number
        CHECK (CHAR_LENGTH(TRIM(invoice_number)) >= 3)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Invoices issued by the agency to client brands (accounts receivable)';

CREATE TABLE IF NOT EXISTS ClientInvoiceItems (
    invoice_item_id INT UNSIGNED   NOT NULL AUTO_INCREMENT,
    invoice_id      INT UNSIGNED   NOT NULL,
    campaign_id     INT UNSIGNED   NULL,
    description     VARCHAR(255)   NOT NULL,
    pricing_type    VARCHAR(20)    NOT NULL,
    quantity        DECIMAL(10, 2) NOT NULL DEFAULT 1.00,
    unit_price      DECIMAL(12, 2) NOT NULL,
    line_total      DECIMAL(12, 2) NOT NULL,
    created_at      DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_client_invoice_items PRIMARY KEY (invoice_item_id),
    KEY idx_client_invoice_items_invoice (invoice_id),
    KEY idx_client_invoice_items_campaign (campaign_id),
    CONSTRAINT fk_client_invoice_items_invoice
        FOREIGN KEY (invoice_id) REFERENCES ClientInvoices (invoice_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT fk_client_invoice_items_campaign
        FOREIGN KEY (campaign_id) REFERENCES Campaigns (campaign_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_client_invoice_items_pricing
        CHECK (pricing_type IN ('fixed', 'per_visit', 'custom')),
    CONSTRAINT chk_client_invoice_items_quantity
        CHECK (quantity > 0),
    CONSTRAINT chk_client_invoice_items_unit_price
        CHECK (unit_price >= 0),
    CONSTRAINT chk_client_invoice_items_total
        CHECK (line_total >= 0
               AND line_total = ROUND(quantity * unit_price, 2)),
    CONSTRAINT chk_client_invoice_items_description
        CHECK (CHAR_LENGTH(TRIM(description)) > 0)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Billed services on a client invoice, optionally linked to a campaign';

CREATE TABLE IF NOT EXISTS ClientPayments (
    client_payment_id     INT UNSIGNED   NOT NULL AUTO_INCREMENT,
    brand_id              INT UNSIGNED   NOT NULL,
    payment_date          DATE           NOT NULL,
    amount                DECIMAL(12, 2) NOT NULL,
    payment_method        VARCHAR(30)    NOT NULL,
    transaction_reference VARCHAR(100)   NULL,
    notes                 VARCHAR(500)   NULL,
    recorded_by           INT UNSIGNED   NOT NULL,
    created_at            DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_client_payments PRIMARY KEY (client_payment_id),
    CONSTRAINT uq_client_payments_id_brand UNIQUE (client_payment_id, brand_id),
    CONSTRAINT uq_client_payments_reference UNIQUE (transaction_reference),
    KEY idx_client_payments_brand_date (brand_id, payment_date),
    CONSTRAINT fk_client_payments_brand
        FOREIGN KEY (brand_id) REFERENCES Brands (brand_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT fk_client_payments_recorded_by
        FOREIGN KEY (recorded_by) REFERENCES Employees (employee_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_client_payments_amount CHECK (amount > 0),
    CONSTRAINT chk_client_payments_method
        CHECK (payment_method IN ('cash', 'bank_transfer', 'mobile_wallet', 'other'))
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Client payments actually received from brands (accounts receivable)';

CREATE TABLE IF NOT EXISTS ClientPaymentAllocations (
    allocation_id     INT UNSIGNED   NOT NULL AUTO_INCREMENT,
    client_payment_id INT UNSIGNED   NOT NULL,
    invoice_id        INT UNSIGNED   NOT NULL,
    brand_id          INT UNSIGNED   NOT NULL,
    allocated_amount  DECIMAL(12, 2) NOT NULL,
    created_at        DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT pk_client_payment_allocations PRIMARY KEY (allocation_id),
    CONSTRAINT uq_client_payment_allocations_pair
        UNIQUE (client_payment_id, invoice_id),
    KEY idx_client_payment_allocations_invoice (invoice_id),
    CONSTRAINT fk_client_payment_allocations_payment
        FOREIGN KEY (client_payment_id, brand_id)
        REFERENCES ClientPayments (client_payment_id, brand_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT fk_client_payment_allocations_invoice
        FOREIGN KEY (invoice_id, brand_id)
        REFERENCES ClientInvoices (invoice_id, brand_id)
        ON DELETE RESTRICT
        ON UPDATE RESTRICT,
    CONSTRAINT chk_client_payment_allocations_amount
        CHECK (allocated_amount > 0)
) ENGINE = InnoDB
  DEFAULT CHARSET = utf8mb4
  COLLATE = utf8mb4_0900_ai_ci
  COMMENT = 'Allocation of a received client payment to one invoice';

-- 4. Financial views (8)

USE mystery_shopper_db;

CREATE OR REPLACE VIEW vw_client_invoice_totals AS
SELECT it.invoice_id,
       COUNT(*)                            AS item_count,
       ROUND(SUM(it.line_total), 2)        AS invoice_total
FROM ClientInvoiceItems it
GROUP BY it.invoice_id;

CREATE OR REPLACE VIEW vw_client_invoice_payments AS
SELECT a.invoice_id,
       COUNT(*)                              AS allocation_count,
       ROUND(SUM(a.allocated_amount), 2)     AS paid_total,
       MAX(p.payment_date)                   AS last_payment_date
FROM ClientPaymentAllocations a
JOIN ClientPayments p ON p.client_payment_id = a.client_payment_id
GROUP BY a.invoice_id;

CREATE OR REPLACE VIEW vw_client_invoice_balances AS
SELECT i.invoice_id,
       i.invoice_number,
       i.brand_id,
       b.brand_name,
       i.status                              AS document_status,
       i.issue_date,
       i.due_date,
       i.currency_code,
       i.notes,
       i.created_by,
       i.created_at,
       i.updated_at,
       COALESCE(t.item_count, 0)             AS item_count,
       COALESCE(t.invoice_total, 0.00)       AS invoice_total,
       COALESCE(p.paid_total, 0.00)          AS paid_total,
       COALESCE(p.allocation_count, 0)       AS allocation_count,
       p.last_payment_date,
       ROUND(GREATEST(COALESCE(t.invoice_total, 0.00) - COALESCE(p.paid_total, 0.00), 0), 2)
                                             AS invoice_balance,
       CASE WHEN i.status = 'issued'
            THEN ROUND(GREATEST(COALESCE(t.invoice_total, 0.00) - COALESCE(p.paid_total, 0.00), 0), 2)
            ELSE 0.00
       END                                   AS outstanding_amount,
       CASE
           WHEN i.status = 'draft' THEN 'draft'
           WHEN i.status = 'void'  THEN 'void'
           WHEN COALESCE(t.invoice_total, 0.00) > 0
                AND COALESCE(p.paid_total, 0.00) >= COALESCE(t.invoice_total, 0.00) THEN 'paid'
           WHEN i.due_date < CURDATE() THEN 'overdue'
           WHEN COALESCE(p.paid_total, 0.00) > 0 THEN 'partially_paid'
           ELSE 'issued'
       END COLLATE utf8mb4_0900_ai_ci        AS display_status,
       CASE
           WHEN i.status = 'issued'
                AND i.due_date < CURDATE()
                AND COALESCE(p.paid_total, 0.00) < COALESCE(t.invoice_total, 0.00)
           THEN DATEDIFF(CURDATE(), i.due_date)
           ELSE 0
       END                                   AS days_overdue
FROM ClientInvoices i
JOIN Brands b ON b.brand_id = i.brand_id
LEFT JOIN vw_client_invoice_totals t ON t.invoice_id = i.invoice_id
LEFT JOIN vw_client_invoice_payments p ON p.invoice_id = i.invoice_id;

CREATE OR REPLACE VIEW vw_brand_receivables AS
SELECT b.brand_id,
       b.brand_name,
       b.status                                                                   AS brand_status,
       COALESCE(SUM(CASE WHEN inv.document_status = 'issued' THEN 1 ELSE 0 END), 0) AS issued_invoice_count,
       COALESCE(SUM(CASE WHEN inv.document_status = 'draft'  THEN 1 ELSE 0 END), 0) AS draft_invoice_count,
       COALESCE(SUM(CASE WHEN inv.document_status = 'void'   THEN 1 ELSE 0 END), 0) AS void_invoice_count,
       ROUND(COALESCE(SUM(CASE WHEN inv.document_status = 'issued'
                               THEN inv.invoice_total ELSE 0 END), 0), 2)           AS invoiced_total,
       ROUND(COALESCE(SUM(CASE WHEN inv.document_status = 'issued'
                               THEN inv.paid_total ELSE 0 END), 0), 2)              AS collected_total,
       ROUND(COALESCE(SUM(CASE WHEN inv.document_status = 'issued'
                               THEN inv.outstanding_amount ELSE 0 END), 0), 2)      AS outstanding_total,
       ROUND(COALESCE(SUM(CASE WHEN inv.display_status = 'overdue'
                               THEN inv.outstanding_amount ELSE 0 END), 0), 2)      AS overdue_total
FROM Brands b
LEFT JOIN vw_client_invoice_balances inv ON inv.brand_id = b.brand_id
GROUP BY b.brand_id, b.brand_name, b.status;

CREATE OR REPLACE VIEW vw_campaign_revenue AS
SELECT c.campaign_id,
       c.campaign_name,
       c.status                                        AS campaign_status,
       c.brand_id,
       br.brand_name,
       COUNT(*)                                        AS invoice_item_count,
       ROUND(SUM(it.line_total), 2)                    AS invoiced_revenue,
       ROUND(SUM(CASE WHEN bal.invoice_total > 0
                      THEN ROUND(bal.paid_total * it.line_total / bal.invoice_total, 2)
                      ELSE 0 END), 2)                  AS collected_revenue
FROM ClientInvoiceItems it
JOIN ClientInvoices inv ON inv.invoice_id = it.invoice_id
JOIN vw_client_invoice_balances bal ON bal.invoice_id = inv.invoice_id
JOIN Campaigns c ON c.campaign_id = it.campaign_id
JOIN Brands br ON br.brand_id = c.brand_id
WHERE inv.status = 'issued'
GROUP BY c.campaign_id, c.campaign_name, c.status, c.brand_id, br.brand_name;

CREATE OR REPLACE VIEW vw_campaign_shopper_costs AS
SELECT cb.campaign_id,
       COUNT(DISTINCT a.assignment_id)          AS assignment_count,
       ROUND(SUM(a.fee_amount), 2)              AS shopper_cost_total
FROM CampaignBranches cb
JOIN Assignments a ON a.campaign_branch_id = cb.campaign_branch_id
GROUP BY cb.campaign_id;

CREATE OR REPLACE VIEW vw_campaign_shopper_payments AS
SELECT cb.campaign_id,
       ROUND(SUM(CASE WHEN p.payment_status = 'paid'
                      THEN p.amount ELSE 0 END), 2)     AS shopper_paid_total,
       ROUND(SUM(CASE WHEN p.payment_status = 'pending'
                      THEN p.amount ELSE 0 END), 2)     AS shopper_pending_total
FROM CampaignBranches cb
JOIN Assignments a ON a.campaign_branch_id = cb.campaign_branch_id
JOIN Payments p ON p.assignment_id = a.assignment_id
GROUP BY cb.campaign_id;

CREATE OR REPLACE VIEW vw_campaign_financials AS
SELECT c.campaign_id,
       c.campaign_name,
       c.status                                                        AS campaign_status,
       c.start_date,
       c.end_date,
       c.brand_id,
       br.brand_name,
       COALESCE(rev.invoiced_revenue, 0.00)                            AS invoiced_revenue,
       COALESCE(rev.collected_revenue, 0.00)                           AS collected_revenue,
       ROUND(COALESCE(rev.invoiced_revenue, 0.00)
             - COALESCE(rev.collected_revenue, 0.00), 2)               AS outstanding_receivable,
       COALESCE(cost.shopper_cost_total, 0.00)                         AS shopper_cost_total,
       COALESCE(pay.shopper_paid_total, 0.00)                          AS shopper_paid_total,
       COALESCE(pay.shopper_pending_total, 0.00)                       AS shopper_pending_total,
       ROUND(COALESCE(cost.shopper_cost_total, 0.00)
             - COALESCE(pay.shopper_paid_total, 0.00), 2)              AS shopper_outstanding,
       ROUND(COALESCE(rev.collected_revenue, 0.00)
             - COALESCE(cost.shopper_cost_total, 0.00), 2)             AS gross_margin_collected,
       ROUND(COALESCE(rev.invoiced_revenue, 0.00)
             - COALESCE(cost.shopper_cost_total, 0.00), 2)             AS gross_margin_invoiced
FROM Campaigns c
JOIN Brands br ON br.brand_id = c.brand_id
LEFT JOIN vw_campaign_revenue rev ON rev.campaign_id = c.campaign_id
LEFT JOIN vw_campaign_shopper_costs cost ON cost.campaign_id = c.campaign_id
LEFT JOIN vw_campaign_shopper_payments pay ON pay.campaign_id = c.campaign_id;

-- 5. Application account

CREATE USER IF NOT EXISTS 'mystery_app'@'localhost' IDENTIFIED BY 'CHANGE_ME_BEFORE_USE';
CREATE USER IF NOT EXISTS 'mystery_app'@'127.0.0.1' IDENTIFIED BY 'CHANGE_ME_BEFORE_USE';

GRANT SELECT, INSERT, UPDATE, DELETE ON mystery_shopper_db.* TO 'mystery_app'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE ON mystery_shopper_db.* TO 'mystery_app'@'127.0.0.1';

FLUSH PRIVILEGES;

-- 6. Audit-log narrowing

REVOKE UPDATE, DELETE ON `mystery_shopper_db`.* FROM 'mystery_app'@'127.0.0.1';

GRANT UPDATE, DELETE ON `mystery_shopper_db`.`assignments`           TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`branches`              TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`brands`                TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`campaignbranches`      TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`campaigncriteria`      TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`campaigns`             TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`employee_accounts`     TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`employees`             TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`evaluationcriteria`    TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`password_reset_tokens` TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`payments`              TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`reportreviews`         TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`sessions`              TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`shoppers`              TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`visitresponses`        TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON `mystery_shopper_db`.`visits`                TO 'mystery_app'@'127.0.0.1';

-- 7. Billing re-grant

GRANT UPDATE, DELETE ON mystery_shopper_db.ClientInvoices           TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON mystery_shopper_db.ClientInvoiceItems       TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON mystery_shopper_db.ClientPayments           TO 'mystery_app'@'127.0.0.1';
GRANT UPDATE, DELETE ON mystery_shopper_db.ClientPaymentAllocations TO 'mystery_app'@'127.0.0.1';

FLUSH PRIVILEGES;
