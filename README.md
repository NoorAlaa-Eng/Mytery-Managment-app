# Mystery Shopper Management System

A university project implementation of an agency workflow for mystery-shopping
operations. It covers the full chain from brands and campaigns through assignments,
visits, reviews, shopper payments, and client billing.

The database design is unchanged: **21 tables**, including 13 frozen business entities,
4 authentication/audit tables, and 4 client-billing tables. The demonstration dataset is
deliberately compact so the relationships are easy to explain.

## Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite, React Router, Lucide |
| Backend | Node.js, Express, Zod |
| Database | MySQL 8.0.46, InnoDB, utf8mb4 |
| Data access | Prisma 6 in introspection mode |
| Auth | Server-side sessions, Argon2id, CSRF, role permissions |

## Quick start

### 1. Create the database

The authoritative schema is
[`database/schema/00_master_install.sql`](database/schema/00_master_install.sql). It
creates the 21 tables, 8 financial views, the restricted `mystery_app` account, and its
privileges.

Replace `CHANGE_ME_BEFORE_USE` in the script with the real application password, then run
it as a MySQL administrator:

```bat
"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" --default-character-set=utf8mb4 -u root -p < database\schema\00_master_install.sql
```

### 2. Configure and start the backend

```powershell
cd backend
Copy-Item .env.example .env
# Set DATABASE_URL to the mystery_app credentials
npm.cmd install
npx prisma generate
npm.cmd run seed
npm.cmd run dev
```

The API runs at `http://localhost:5000`.

`npm.cmd run seed` rebuilds the 17 business tables. It leaves `employee_accounts`,
`sessions`, `password_reset_tokens`, and `audit_logs` untouched, so activation links and
sessions survive a seed run.

### 3. Start the frontend

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

The application runs at `http://localhost:5173`.

## Demo accounts

The seed upserts five employee records, one per role:

| Employee | Email | Role |
| --- | --- | --- |
| Mohamed Ismail | `mohamed.ismail@demo-agency.test` | admin |
| Nour Alaa | `nour.alaa@demo-agency.test` | manager |
| Ahmed Walid | `ahmed.walid@demo-agency.test` | reviewer |
| Mohamed Ehab | `mohamed.ehab@demo-agency.test` | finance |
| Mona Saleh | `mona.saleh@demo-agency.test` | campaign_manager |

Accounts are invited with one-time activation links. After activation, each employee sets
their own password. The database never stores a plaintext password.

## Compact dataset

| Table group | Rows |
| --- | --- |
| Brands / branches / employees / shoppers | 2 / 3 / 5 / 5 |
| Criteria / campaigns / campaign branches / campaign criteria | 7 / 3 / 4 / 11 |
| Assignments / visits / visit responses / reviews | 5 / 5 / 24 / 4 |
| Shopper payments | 3 |
| Client invoices / invoice items / client payments / allocations | 2 / 2 / 1 / 1 |

The story is presented as of **2026-12-12**:

- one active campaign, one completed campaign, one draft campaign;
- two open assignments, including one overdue assignment;
- one visit awaiting review and one report requiring correction;
- EGP 2,100 paid to shoppers and EGP 1,000 still pending;
- two issued client invoices, one partially settled and one unpaid.

## Database and Prisma

The SQL schema is the source of truth. Prisma is an introspected client, not the schema
owner:

- `prisma db pull` generated [`backend/prisma/schema.prisma`](backend/prisma/schema.prisma).
- `npx prisma generate` creates the JavaScript client.
- There are **no Prisma migrations** and `prisma db push` is never used.
- Raw SQL is used for the eight financial views and for row-locking transactions.

This keeps the frozen ERD, `CHECK` constraints, views, and audit privileges under the
reviewed SQL scripts.

## Tests

### Backend unit tests

```powershell
cd backend
node tests/assignment-rules-unit.js
node tests/authz-unit.js
node tests/billing-unit.js
```

### Frontend tests and build

```powershell
cd frontend
npm.cmd test
npm.cmd run build
```

### Database checks

```bat
"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u mystery_app -h 127.0.0.1 -p mystery_shopper_db < database\tests\01_verify_schema.sql
"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u mystery_app -h 127.0.0.1 -p mystery_shopper_db < database\tests\02_verify_demo_data.sql
```

Both are read-only and must end with `OVERALL PASS`. Prisma does not verify the live
database: `schema.prisma` is an introspected mirror, and it does not cover the `CHECK`
constraints, views, or grants. These two scripts are the only checks that the installed
MySQL schema and demo data still match the ERD.

## Project layout

```text
backend/       Express API and Prisma client
database/      Schema, compact snapshot, and two verification scripts
frontend/      React application
```

## Design freeze

The 13 core entities, 21 tables, relationships, columns, roles, and constraints are
unchanged. Do not add, remove, rename, or reshape an entity without explicit approval.
