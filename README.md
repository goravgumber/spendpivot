# SpendPivot

**Submit. Review. Stay in control.**

SpendPivot is a multi-tenant B2B SaaS expense management and approval platform. Each company operates in an isolated organization boundary with its own users, expenses, categories, approvals, notifications, and audit history.

## Product status

The initial database foundation and web/API shells are in place. Authentication, protected expense APIs, approvals, and notification delivery are follow-on slices.

## Architecture direction

- React, Vite, TypeScript for the web client.
- Node.js, Express, TypeScript modular monolith for APIs.
- Supabase-managed PostgreSQL with Prisma for relational data.
- Private Supabase object storage for receipts.
- Socket.IO for real-time notification delivery (planned); persisted PostgreSQL notifications remain the source of truth.
- Redis and BullMQ are deferred until background jobs require them.
- Subscription billing and payment processing are not implemented.

Every organization-owned row carries an `organizationId`. Cross-tenant foreign keys are prevented with compound relations, and authorization in future protected APIs must derive tenant scope from the authenticated server context. Client supplied tenant identifiers never grant access.

## Organization onboarding

1. A company registers and an Organization record is created.
2. The registering user becomes that organization's Admin.
3. The Admin invites employees and managers.
4. The Admin assigns employees to managers in the same organization.

Seeded demo organizations are suitable for early demos. Public self-registration and billing are not prerequisites for the first working product.

## Local development

Requirements: Node.js 20.19+ and npm. Copy `.env.example` to `.env` and provide Supabase PostgreSQL connection strings before running database commands. `DATABASE_URL` is the pooled runtime connection; `DIRECT_URL` is used by Prisma CLI migration commands. No credentials are committed.

```powershell
npm install
npm run db:generate
npm run db:validate
npm run db:seed
```

Start the API and web client in separate terminals:

```powershell
npm run dev:api
npm run dev:web
```

The API liveness endpoint is `http://127.0.0.1:4000/api/v1/health/live`. Readiness checks PostgreSQL and returns `503` until `DATABASE_URL` points to an available database. The Vite development server proxies `/api` to the API.

`npm test` generates the Prisma client, checks TypeScript and Prisma schema validity, and executes database integrity tests against an isolated in-memory PostgreSQL-compatible engine. The `test:db` checks do not require cloud credentials. The seed command creates a demo organization, a demo Admin profile, and default categories. It does not create authentication credentials. Do not expose Supabase service-role credentials to the browser.

## Architecture and security

- [Domain model](docs/architecture/domain-model.md)
- [Database design](docs/architecture/database-design.md)
- [Architecture decisions and alternatives](docs/architecture/architecture-decisions.md)
- [Authorization matrix](docs/security/authorization-matrix.md)
- [Expense lifecycle](docs/workflows/expense-lifecycle.md)
- [Product backlog and MVP acceptance criteria](docs/product/product-backlog.md)
- [Implementation progress and known blockers](docs/implementation/implementation-progress.md)
