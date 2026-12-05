# SpendPivot

**Submit. Review. Stay in control.**

SpendPivot is a multi-tenant B2B SaaS expense management and approval platform. Each company operates in an isolated organization boundary with its own users, expenses, categories, approvals, notifications, and audit history.

## Product status

The project is being initialized. The first implementation slice establishes the tenant-aware PostgreSQL data model and Prisma migration workflow. Authentication, expense APIs, approval screens, and notifications are planned follow-on slices.

## Architecture direction

- React, Vite, TypeScript for the web client.
- Node.js, Express, TypeScript modular monolith for APIs.
- Supabase-managed PostgreSQL with Prisma for relational data.
- Private Supabase object storage for receipts.
- Socket.IO for real-time notification delivery; persisted PostgreSQL notifications remain the source of truth.
- Redis and BullMQ are deferred until background jobs require them.
- Subscription billing and payment processing are not implemented.

## Local development

Requirements: Node.js LTS and npm. Copy `.env.example` to `.env` and provide local or Supabase PostgreSQL connection strings before running database commands.

```powershell
npm install
npm run db:generate
npm run db:validate
```

See [database design](docs/architecture/database-design.md) and [implementation progress](docs/implementation/implementation-progress.md) for current setup and blockers.
