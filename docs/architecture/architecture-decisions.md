# Architecture decision records

## ADR-001: Multi-tenant organization boundary

**Decision:** Every user belongs to one Organization in the initial version. All organization-owned records carry `organizationId`; compound foreign keys enforce tenant-consistent references. Protected APIs derive the tenant from authenticated context.

**Alternatives:** A separate database per customer gives stronger physical separation but adds provisioning and operational cost; a shared schema without tenant keys makes accidental cross-tenant references easier. A shared PostgreSQL database with explicit tenant keys and compound constraints fits the current product and supports multiple customers from day one.

**Future:** Add database row-level security as defense in depth after service-role and connection behavior is designed and tested. Billing plans, trial periods, usage limits, invoices, branding, and integrations can be modeled as organization-associated modules without changing the tenant root.

## ADR-002: PostgreSQL through Supabase instead of MongoDB

**Decision:** Supabase-managed PostgreSQL is the system of record. Expenses, users, organizations, reviews, and audit history have relational integrity and transactional workflow transitions. PostgreSQL foreign keys, unique constraints, decimal arithmetic, indexes, and transactions directly support those needs.

**Alternative:** MongoDB offers flexible documents, but cross-entity approval integrity and tenant-safe relationships would require more application-side enforcement. The workflow's consistency requirements favor relational data.

## ADR-003: Prisma ORM for schema and access

**Decision:** Prisma defines models, generated types, and versioned SQL migrations. PostgreSQL remains authoritative for relational constraints. Raw SQL is retained for database checks/triggers not expressible in the Prisma schema. The current dependency tree overrides Prisma CLI's pinned `effect` dependency to patched version 3.22.1; remove this override when the Prisma release updates its pin.

**Alternative:** Handwritten SQL gives full control but increases repetitive mapping and typing work. Prisma is appropriate for the TypeScript modular monolith; migrations remain reviewable SQL. Prisma ORM 7 uses a root `prisma.config.ts` and driver adapters.

## ADR-004: React + Vite instead of Next.js

**Decision:** Use React + Vite for the authenticated application UI. Server rendering and public content SEO are not central to an internal expense workflow. The separate Express API keeps authentication and tenant authorization explicit.

**Trade-off:** Vite does not provide the integrated server rendering, routing, or server actions of Next.js. React Router and the API supply those application concerns without coupling UI rendering to backend authorization.

## ADR-005: Express modular monolith instead of heavier frameworks or microservices

**Decision:** Organize the Node.js/Express API into domain modules within one deployable service. Keep expense, approval, organization, notification, and audit boundaries clear.

**Alternatives:** A heavier opinionated framework can supply more conventions, but Express keeps the initial service small and familiar. Microservices add network, deployment, and consistency costs before independent scaling is needed. Split services only when operational evidence justifies it.

## ADR-006: Supabase managed PostgreSQL

**Decision:** Use Supabase for managed PostgreSQL and private receipt storage. It provides the selected cloud database and storage in one platform. Keep database access behind the backend so credentials and tenant authorization are not delegated to the browser.

**Alternatives:** Other managed PostgreSQL providers are viable. Revisit if regional, compliance, availability, or cost needs exceed Supabase's fit. Supabase is not a substitute for server-side authorization.

## ADR-007: Persist notifications in PostgreSQL; use Socket.IO for delivery

**Decision:** Store notifications durably in PostgreSQL and use Socket.IO as a realtime wake-up channel. Offline users still see notifications when they return.

**Alternative:** Polling is simpler and may be adequate at very low traffic. Socket.IO is retained because realtime inbox updates are a product requirement, while persisted rows avoid making socket delivery the source of truth.

## ADR-008: Defer Redis and BullMQ

**Decision:** Do not add Redis until asynchronous jobs, retries, rate limits, or workload volume justify it. PostgreSQL is the durable store for business notifications and audit events; Socket.IO is for transient delivery.

**Trade-off:** A transactional outbox and background worker will be needed for reliable event delivery at scale. Avoiding Redis now reduces deployment and operational complexity; add a queue when a real job-processing requirement appears.

## ADR-009: Deploy web, API, and realtime from one Railway service

**Decision:** Build the React client into static assets served by Express, alongside the REST API and Socket.IO on one origin. Railway uses Nixpacks; an equivalent Docker image is provided for portable container hosting. Railway's build explicitly includes development dependencies for Vite and TypeScript; the Prisma CLI remains a production dependency because startup deploys migrations before binding the HTTP server. The Docker runtime prunes development dependencies and runs as the unprivileged Node user. Allowed browser origins remain exact and environment-configured for local development or any separately hosted frontend.

**Trade-off:** A single service keeps cookie and realtime configuration simple for the MVP. Split services or add a CDN when scale or independent release needs justify the added operational complexity.
