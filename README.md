# SpendPivot

**Submit. Review. Stay in control.**

SpendPivot is a mobile-first, multi-tenant B2B expense management and approval platform for growing businesses.

## Current MVP

The repository now includes organization registration, Admin-managed teams, login and rotating sessions, tenant-scoped expense submission and review, immutable review/edit/audit history, persistent and live notifications, organization analytics, duplicate warnings, and private receipt upload/download endpoints. The web client contains responsive Admin, Manager, and Employee workflows.

The application is configured for Supabase PostgreSQL and private Supabase Storage. All five Prisma migrations have been applied to the configured Supabase database, and Prisma reported the schema up to date. The private `expense-receipts` bucket is provisioned with a 10 MB limit and PDF/JPEG/PNG/WebP restrictions. The receipt upload flow has not been exercised, and no live application deployment has been performed.

## Architecture

- React, Vite, TypeScript, React Router, Tailwind, TanStack Query, and Recharts for the web client.
- Node.js, Express, TypeScript, and versioned REST endpoints in a modular monolith.
- Prisma 7 with PostgreSQL driver adapter for a Supabase-managed PostgreSQL system of record.
- Socket.IO sends live notification signals; PostgreSQL remains the durable notification source.
- Supabase private object storage holds receipts. The service-role key is used only by the API.
- Expense values use PostgreSQL `numeric(18,2)` and exact decimal strings. The initial reporting currency is INR.
- Redis, background queues, subscription billing, payments, OCR, and complex approval policy are deferred.

Each user belongs to one Organization in this initial version. Business rows include `organizationId`; compound foreign keys preserve tenant-consistent references. Every protected API obtains the organization and role from the authenticated database-backed session, and resource queries also enforce role ownership or assignment. Client-supplied organization IDs never grant access.

## Organization onboarding

1. A company registers; the Organization, default categories, and first Admin are created atomically.
2. The Admin creates Managers, then Employees and their Manager assignment.
3. Team members sign in with their temporary password and must change it before using business APIs.

The current implementation creates accounts and exposes a secure one-time temporary password field to the Admin. Email delivery/invitation links are not configured. Seeded demo users are also available for local or hackathon environments.

## Local development

Requirements: Node.js 20.19+ and npm. Copy `.env.example` to `.env`. Set a random `JWT_SECRET` (at least 32 bytes), Supabase PostgreSQL URLs, and private Storage settings. Keep `.env` and all secrets outside Git.

```powershell
npm install
npm run db:generate
npm run db:validate
npm test
```

`DATABASE_URL` is the pooled application connection. `DIRECT_URL` is used by Prisma migration commands. `SUPABASE_URL` must be a project API root (for example, `https://<project-ref>.supabase.co`), not the Supabase dashboard URL. Custom project domains must be listed exactly in `SUPABASE_STORAGE_ALLOWED_HOSTS` as comma-separated hostnames. Configure a private Storage bucket named by `SUPABASE_RECEIPTS_BUCKET` (default `expense-receipts`); bucket names may contain lowercase letters, numbers, and hyphens. Keep `SUPABASE_SERVICE_ROLE_KEY` server-only; never expose it to the web client.

For a seeded demo, set a local `DEMO_PASSWORD` with at least 12 characters and run `npm run db:seed`. Seeded accounts are `admin@spendpivot.demo`, `manager@spendpivot.demo`, and `employee@spendpivot.demo`; the password is supplied only by `DEMO_PASSWORD` and is never printed. The seed is disabled in production.

To populate an existing non-production organization for hands-on review, set `SPENDPIVOT_DEMO_ORG_SLUG` and `SPENDPIVOT_DEMO_CONFIRM` to the same exact organization slug, then run `npm run db:seed:workspace-demo`. This adds a demo Manager, two demo Employees, and sample expenses across pending, edited, approved, and rejected states, plus their history and notifications. The script refuses production, pre-existing demo accounts, and duplicate demo expenses; it does not reset or overwrite existing data. It prints a generated password once for the three demo accounts; change or deactivate those accounts after review.

Run the API and web client in separate terminals:

```powershell
npm run dev:api
npm run dev:web
```

The API liveness endpoint is `http://127.0.0.1:4000/api/v1/health/live`. Readiness checks PostgreSQL and returns `503` when the database is unavailable. Vite proxies `/api` and `/socket.io` to the API. Local API CORS allows exactly the two local Vite origins `http://localhost:5173` and `http://127.0.0.1:5173`; set `FRONTEND_ORIGINS` to comma-separated exact origins when changing this.

Use the [manual MVP verification checklist](docs/implementation/manual-verification.md) to exercise the seeded role workflows, receipts, analytics, and tenant boundaries in a browser.

## Deployment

The repository includes a Railway single-service configuration in `railway.json` and a production `Dockerfile`. Railway installs build-time dependencies explicitly, builds the Vite frontend and TypeScript API, and keeps the Prisma CLI available at runtime because `npm start` deploys pending migrations before starting Express. The Docker image builds the frontend and API, prunes development dependencies, runs as the unprivileged Node user, and applies pending migrations on startup. Express serves the built frontend and SPA routes from the same origin while API and Socket.IO paths remain reserved. The server binds to `0.0.0.0` on the configured `PORT`. No seed step runs during build or startup. `.dockerignore` excludes environment files, generated artifacts, and the local design-reference directory from image builds.

Build the container from the repository root with `docker build -t spendpivot:local .`. The image expects the same server-side environment variables listed above; it does not embed `.env` or run a seed. Container build and startup have not been verified in this workspace.

Configure these production variables in Railway's secret environment: `DATABASE_URL` (Supabase pooled application URL), `DIRECT_URL` (Supabase direct/session migration URL), `JWT_SECRET` (random secret of at least 32 bytes), `FRONTEND_ORIGINS` (the exact public app origin, no trailing slash), `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` for private receipt storage. `SUPABASE_RECEIPTS_BUCKET` is optional and defaults to `expense-receipts`. Do not expose service credentials to Vite or commit secrets. Ensure the Supabase database is reachable before deploying; the startup migration command uses `DIRECT_URL` and does not seed data.

The deployment configuration is prepared. All five current migrations are applied to Supabase; no live Railway deployment or receipt upload is claimed.

The migrations include the tenant-aware database foundation, authentication/session data, INR enforcement, independent approver validation, and reviewer-role snapshots. They were deployed without a database reset or seed operation; workspace demo records were added later at the user's request.

## Verification

`npm test` generates the Prisma client, checks TypeScript, builds the production web bundle, validates the schema, and runs API/database tests. API integration tests use an isolated PGlite PostgreSQL-wire server with Prisma; database integrity tests execute the migrations in isolated PGlite. These checks do not replace validation against a provisioned Supabase project.

## Architecture and security documentation

- [Domain model](docs/architecture/domain-model.md)
- [Database design](docs/architecture/database-design.md)
- [Architecture decisions](docs/architecture/architecture-decisions.md)
- [Authorization matrix](docs/security/authorization-matrix.md)
- [Expense lifecycle](docs/workflows/expense-lifecycle.md)
- [Product backlog and acceptance criteria](docs/product/product-backlog.md)
- [Implementation progress and blockers](docs/implementation/implementation-progress.md)
