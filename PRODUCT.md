# Product

## Platform

web

## Stack

Confirmed by the project brief: React + Vite + JavaScript with React Router and Lucide React on the frontend; Node.js + Express + JavaScript on the backend; MySQL 8.0.46 (`mystery_shopper_db`) accessed through Prisma ORM 6. No substitutions without discussion.

## Users

Agency employees operating an internal management system:

- Operations administrators/managers who create campaigns, select branches and assign shoppers.
- Reviewers who evaluate submitted visit reports and issue decisions across multiple review rounds.
- Finance staff who track assignment fees and payments, and who raise client invoices, record the money received and follow the receivables.
- Data-entry staff who register brands, branches, shoppers and record visit responses on shoppers' behalf.

Mystery shoppers are subjects of the data, not users: they have no login account in the approved schema.

## Product Purpose

Run the agency's mystery-shopping operations end to end: register brands and branches, plan campaigns with weighted evaluation criteria, assign shoppers to campaign branches, record visits and responses, review reports, confirm completion and track payments. Success means staff can complete and trust real operational work in one coherent system.

## Positioning

An internal operations product built directly on an already approved 13-table relational design, representing realistic mystery-shopping workflows (multiple visits, multiple review rounds, installments, deadline pressure) instead of a rigid demo workflow. The database remains the source of truth.

## Operating Context

Local Windows 11 development with VS Code, a local MySQL 8.0.46 server, and the demo running on localhost. Agency staff work at laptop/desktop resolutions with dense operational tables, filters and forms. Data may contain both Arabic and English values even when the interface language is English.

## Capabilities and Constraints

- 13 approved business tables: Brands, Branches, Shoppers, Employees, Campaigns, CampaignBranches, Assignments, Visits, EvaluationCriteria, CampaignCriteria, VisitResponses, ReportReviews, Payments. Milestone 3 added four authentication tables and Milestone 6 four client-billing tables; the 13-entity mapping itself stays frozen.
- 13 primary keys, 14 foreign keys, 8 unique constraints, 24 CHECK constraints on the frozen core; schema changes only through approved, additive, versioned scripts.
- No destructive SQL, no `prisma db push`, no migrations, no schema edits without explicit approval.
- The application uses a dedicated restricted MySQL account, never root; credentials live in environment variables and are never committed.
- Business rules enforced where the schema cannot: campaign branches must belong to the campaign's brand; campaign criteria weights must total 100% on activation; a response must use a criterion of the visit's campaign; required criteria must be answered before submission; assignment completion requires at least one visit, fulfilled visit obligations, all latest reviews approved and manager confirmation; payments require completion/approval and must not exceed the agreed fee; review history is append-only.
- Payment rules: shopper fees require an approved report and never exceed the agreed fee; client invoices are issued to a brand, can carry fixed, per-visit or custom lines (with or without a campaign), and receipts are allocated to issued invoices only. Cross-brand allocation and overpayment are rejected, and receipts are recorded inside a transaction that locks the invoice rows.
- Money in and money out stay separate: receivables (what clients owe) and payables (what shoppers are owed) are reported side by side, and profitability is expressed as a **gross campaign margin** (revenue − shopper cost), never net profit, because agency operating costs are outside the system.
- Derived values are computed, not duplicated. Invoice states `partially_paid`, `paid` and `overdue` are derived from allocations and due dates in SQL views.
- Priority surfaces for the first demo: Dashboard, Campaigns, Shoppers, Assignments, Visits/Reviews, Shopper payments, plus the Milestone 6 financial surfaces (overview, client invoices, client payments, receivables, campaign profitability).
- Authentication and authorization are implemented (Milestone 3): server-side sessions, Argon2id, CSRF, per-route permissions and an append-only audit trail.
- Compact demonstration data is loaded: 2 brands, 3 branches, 5 employees, 5 shoppers, 3 campaigns, 5 assignments, 5 visits, 3 shopper payments and 2 fictional client invoices, presented as of 2026-12-12. No metric or record may be fabricated and presented as real; brand names are disclosed as demonstration data only.

## Brand Commitments

- Product display name confirmed as **Mystery Shopper**.
- The brief's visual direction is binding: understated, premium operational interface; warm neutral/off-white backgrounds; white or subtly differentiated surfaces; deep forest green or dark teal as a restrained accent; charcoal typography; subtle borders; no decorative gradients, glassmorphism, oversized rounded cards or generic SaaS dashboard styling.
- Bilingual-readiness for Arabic and English data is required.

## Evidence on Hand

- Approved and verified SQL schema: `database/schema/00_master_install.sql`.
- Compact schema and data checks: `database/tests/01_verify_schema.sql` and `database/tests/02_verify_demo_data.sql` (both OVERALL PASS on MySQL 8.0.46).
- Database currently contains 21 tables, 8 views, and the compact demonstration dataset.
- No real agency records, testimonials, benchmarks or brand assets exist yet; do not invent them.

## Product Principles

1. Operational truth over decoration: every number and status must trace to the database.
2. Preserve history: reviews, visits and payments are append-only/auditable by design.
3. Make the next action obvious: dense but scannable tables, clear statuses, sensible defaults.
4. Honor the frozen schema: validate business rules in services, never reshape the database.
5. Bilingual by construction: layout and components must tolerate Arabic and English content.

## Accessibility & Inclusion

Readable contrast on the warm neutral palette, keyboard-operable navigation and forms, visible focus states, and layouts that remain usable with longer Arabic/English labels. No formal accessibility standard has been confirmed.
