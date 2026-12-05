# SpendPivot product backlog

This backlog extends the existing multi-tenant modular-monolith plan. Priority A is the MVP acceptance scope; Priority B follows the complete core expense workflow; Priority C is future product development. No feature below changes the approved database-foundation migration. Proposed schema changes belong in a later reviewed migration.

## Priority A — MVP

### A1. Approval security

- **Business problem:** Approval must be independent, correctly assigned, non-duplicated, and confined to one organization.
- **User roles:** Employees and Managers submit expenses; the captured assigned Manager reviews employee expenses; an Admin can review any expense in their organization.
- **Expected behavior / acceptance criteria:** The submitter cannot approve their own expense, even if they are an Admin. A Manager can review only an expense submitted by an employee currently assigned to them and only when they are the captured approver. An Admin may review any expense in their own organization, subject to the no-self-approval rule. Every review lookup and mutation is organization-scoped using authenticated context. Concurrent or repeated decisions result in one final decision; a stale version is rejected without overwriting the committed review. Manager/admin expenses require an independent eligible approver; if none exists, submission explains that another Admin must be added.
- **Data-model impact:** Existing `Expense.approverId`, `Expense.version`, `ExpenseReview`, tenant composite foreign keys, and unique review-per-version key are the base. No required new field. Retain immutable review rows and decision timestamps.
- **Security implications:** Never accept reviewer role, organization, submitter, or approver identity from request parameters. Compare actor and submitter IDs before review. Enforce tenant, role, manager assignment, captured approver, current status, and expected version in the same transaction.
- **Testing requirements:** Cross-organization review; same-organization but unassigned Manager; employee and Admin self-approval; Admin reviewing another user's expense; duplicate and concurrent decisions; forged organization ID; stale version; inactive reviewer.
- **Priority:** A — MVP blocker.

### A2. Duplicate expense warning

- **Business problem:** Employees can accidentally submit the same expense more than once.
- **User roles:** Employee receives the warning; an authorized user may open the linked existing expense.
- **Expected behavior / acceptance criteria:** On submission and relevant edits, search for a likely match using the authenticated employee, amount, expense date, and category. Show a non-blocking warning with a link to each accessible possible match. The employee may continue; a match never automatically rejects or merges a request. The result set must be limited to the same organization and submitter.
- **Data-model impact:** No required new table or field. Reuse `Expense` fields. Review the query plan and add an organization/submitter/date/amount/category index only if measurements show a need.
- **Security implications:** Tenant and submitter scope are mandatory. Do not expose another employee's expense through warning results or an unscoped ID link.
- **Testing requirements:** Exact-match warning; differences in each comparison field; same values in another organization; same organization but another employee; link authorization; user can proceed despite warning; duplicate lookup race does not block submission.
- **Priority:** A — MVP.

### A3. Approval and revision history

- **Business problem:** Employees and auditors need to understand how an expense changed and who made each decision.
- **User roles:** Expense owner, assigned Manager, and organization Admin, subject to expense-view authorization.
- **Expected behavior / acceptance criteria:** Expense details show chronological submitted/edited/reviewed events, reviewer identity, decision, remarks, and decision time. Each edit revision remains visible. A committed review or past revision cannot be silently replaced or deleted. The current status is derived from the latest valid workflow transition.
- **Data-model impact:** Existing `ExpenseReview` and append-only `ExpenseEditHistory` store the required facts; `AuditLog` records relevant actions. No required migration unless later history events need a separate event-type model.
- **Security implications:** History is tenant-scoped and inherits the parent expense's employee/manager/Admin visibility. Redact sensitive metadata and never expose storage credentials.
- **Testing requirements:** Multiple edits remain ordered; reviewer identity and remarks render correctly; concurrent review cannot rewrite history; employees cannot inspect another employee's history; cross-organization history is denied; audit/edit rows reject update and delete.
- **Priority:** A — MVP.

### A4. Admin analytics

- **Business problem:** Admins need a concise view of submission volume and approval outcomes for their company.
- **User roles:** Admin only.
- **Expected behavior / acceptance criteria:** Show today's submitted request count and submitted amount, plus pending, approved, and rejected counts and amounts as separate values. Optional date filters apply consistently. Today's boundary uses the organization's configured IANA time zone. Amounts are grouped by currency; never add unlike currencies into a misleading total. Define the dashboard's status totals as the current status of expenses submitted in the selected date range.
- **Data-model impact:** Reuse `Expense.status`, `amount`, `currency`, and `submittedAt`. Add `Organization.timeZone` with a UTC default in a later migration, and validate it as an IANA time-zone name. Use organization-scoped PostgreSQL aggregate queries; avoid loading expense rows into application memory.
- **Security implications:** Check Admin role and organization scope on every aggregate query. Do not trust organization or date-range values to select another tenant. Apply query bounds and sensible maximum date ranges.
- **Testing requirements:** Today boundary across time zones and daylight-saving changes; date filters; each status bucket; mixed currencies grouped separately; empty organization; cross-tenant aggregate isolation; Manager/Employee denial; forged organization ID denial.
- **Priority:** A — MVP.

### A5. Receipt upload and preview

- **Business problem:** Reviewers need supporting evidence while the company keeps receipt files private.
- **User roles:** Employee uploads an optional receipt; expense owner, assigned Manager, and organization Admin can preview/download only when authorized to view the parent expense.
- **Expected behavior / acceptance criteria:** Upload supports an agreed allow list (initially JPEG, PNG, and PDF) and configurable size cap (initial proposal: 10 MB). Validate file signatures as well as declared MIME type and size. Store bytes in a private object-storage bucket and metadata in `ExpenseAttachment`. Generate an opaque server-side tenant/expense-scoped key. Preview supported files and issue short-lived signed download access only after authorizing the parent expense.
- **Data-model impact:** Existing `ExpenseAttachment` supports key, original name, content type, size, upload timestamp, and tenant/expense relation. No new table required; add checksum or scan state only if a concrete integrity/scanning requirement is adopted.
- **Security implications:** Keep the bucket private; never accept a storage key as proof of access; defend against MIME spoofing, path traversal, oversized uploads, and public URL leakage. Do not log receipt bytes or credentials. Apply authorization on upload, preview, and download.
- **Testing requirements:** Allowed and rejected file types; spoofed MIME; oversize and empty files; private bucket behavior; cross-tenant and unauthorized employee access; expired signed URL; orphan cleanup; tenant-scoped storage key generation.
- **Priority:** A — MVP.

## Priority B — After the core workflow

### B1. CSV export

- **Business problem:** Finance teams need to analyze and archive expense records outside the app.
- **User roles:** Admin; narrower Manager export may be considered after authorization review.
- **Expected behavior / acceptance criteria:** Export the selected, authorized expense set with stable column names, date/currency values, and filters that match the visible report. Large exports stream with bounded memory. Spreadsheet formula-leading cells are escaped.
- **Data-model impact:** No required change to current entities; use scoped queries and a versioned export format.
- **Security implications:** Enforce organization and role scope, exclude secrets and storage keys, and audit export events because CSV can contain bulk personal/financial data.
- **Testing requirements:** Tenant and role isolation; filter parity; Unicode and CSV escaping; spreadsheet formula injection; large streaming result; audit record creation.
- **Priority:** B — backlog; defer until core workflow is complete.

### B2. Department-wise reporting

- **Business problem:** Admins need to understand spend distribution across company departments.
- **User roles:** Admin; department managers only if a later policy explicitly grants it.
- **Expected behavior / acceptance criteria:** Group expense counts and amount by department and currency for a selected submission period; do not combine currencies.
- **Data-model impact:** Add an organization-owned `Department` model, a tenant-safe optional User department relation, and an `Expense.departmentId` snapshot captured at submission so later employee transfers do not rewrite historical reporting.
- **Security implications:** Department identifiers and aggregates remain organization-scoped; prevent inference from another tenant or unauthorized department.
- **Testing requirements:** Tenant-safe assignment; department transfer preserves old expense attribution; unassigned users; mixed currencies; Admin-only authorization; cross-tenant aggregate denial.
- **Priority:** B — backlog; defer until core workflow is complete.

### B3. Configurable expense categories

- **Business problem:** Organizations need categories that reflect their own spending policies.
- **User roles:** Admin configures; employees select; Managers and Admins review.
- **Expected behavior / acceptance criteria:** Admins create, rename, activate, and deactivate organization-owned categories. Existing expenses retain their historical category label; categories in use are deactivated rather than deleted.
- **Data-model impact:** Existing `ExpenseCategory` is tenant-scoped with active state and tenant-unique slug. Consider a category-name snapshot on Expense if rename history must preserve the original display label.
- **Security implications:** Only an Admin in the same organization may change categories; client-supplied category IDs are validated against authenticated tenant scope.
- **Testing requirements:** Role checks; duplicate slug within one organization; same slug across organizations; in-use deactivation; category edits do not cross tenants; historical labels.
- **Priority:** B — backlog; defer until core workflow is complete.

### B4. Organization-level expense limits

- **Business problem:** Companies need to set spending thresholds and identify policy breaches.
- **User roles:** Admin configures limits; Employees see guidance; Managers/Admins review exceptions.
- **Expected behavior / acceptance criteria:** Configure a limit by a defined scope (organization, category, or employee) and period. MVP follow-up should begin with warnings; any blocking behavior requires a separately approved policy decision.
- **Data-model impact:** Add tenant-owned policy/limit records with currency, amount, period, effective dates, and scope. Do not mix currencies in comparisons.
- **Security implications:** Only same-organization Admins configure limits. Avoid leaking another employee's individual limit or spend data.
- **Testing requirements:** Tenant-scoped configuration; period boundaries; currency handling; overlapping limits; role permissions; warning behavior; no unintended submission rejection.
- **Priority:** B — backlog; defer until core workflow is complete.

### B5. Monthly spending reports

- **Business problem:** Admins need a repeatable monthly summary without manually rebuilding filters.
- **User roles:** Admin; recipients must be authorized organization users.
- **Expected behavior / acceptance criteria:** Generate a month-bounded, organization-scoped summary with status and currency breakdown; allow an Admin to download or request delivery. Define timezone and whether report measures submission date or expense date before implementation.
- **Data-model impact:** Existing expenses suffice for on-demand reporting. Persist report definitions/snapshots only if reproducibility or scheduled delivery requires them.
- **Security implications:** Restrict report generation and delivery to authorized recipients; avoid sending data to unverified addresses; audit downloads and delivery.
- **Testing requirements:** Calendar/month and timezone boundaries; status and currency totals; organization isolation; recipient authorization; report consistency for closed periods.
- **Priority:** B — backlog; defer until core workflow is complete.

## Priority C — Future product development

### C1. Receipt OCR

- **Business problem:** Reduce manual entry from receipt images.
- **User roles:** Employee reviews extracted suggestions; Admin may configure availability.
- **Expected behavior / acceptance criteria:** Extract merchant, date, amount, and currency as suggestions with confidence and source receipt reference. Never silently submit or approve extracted values; user confirms them.
- **Data-model impact:** Add optional extraction result/status linked to an attachment, with provider-neutral normalized fields and confidence metadata.
- **Security implications:** Receipt data may contain personal and financial details; use approved processors, retention limits, tenant scoping, and explicit data handling rules.
- **Testing requirements:** Extraction failures, low confidence, locale/currency cases, duplicate processing idempotency, tenant separation, user confirmation, and retention.
- **Priority:** C — future; do not implement now.

### C2. HRMS integration

- **Business problem:** Avoid duplicating employee roster and department maintenance.
- **User roles:** Admin configures and monitors synchronization.
- **Expected behavior / acceptance criteria:** Synchronize approved employee fields with explicit mapping, conflict handling, and deactivation behavior; keep manager assignment within one organization.
- **Data-model impact:** Add integration configuration, external identity mappings, sync cursor/status, and possibly department mapping. Encrypt secrets outside ordinary fields.
- **Security implications:** Least-privilege credentials, tenant-scoped mappings, secret rotation, audit trail, and least-data synchronization.
- **Testing requirements:** Mapping conflicts, retries/idempotency, manager cycles, cross-tenant identifiers, revoked credentials, partial sync, deactivation history.
- **Priority:** C — future; do not implement now.

### C3. Accounting integrations

- **Business problem:** Reduce manual re-entry of approved expenses into accounting workflows.
- **User roles:** Admin configures; finance users review export/sync outcomes.
- **Expected behavior / acceptance criteria:** Map categories and currencies, export only approved records, support retries without duplicate postings, and surface reconciliation failures.
- **Data-model impact:** Add tenant-scoped integration settings, account mappings, and idempotent export/delivery records.
- **Security implications:** Encrypt credentials, scope each integration to one organization, authorize exports, and audit financial data transfers.
- **Testing requirements:** Mapping validation, duplicate retry, partial failure, currency behavior, revoked access, tenant isolation, and reconciliation.
- **Priority:** C — future; do not implement now.

### C4. Automated approval reminders

- **Business problem:** Pending approvals can remain unnoticed.
- **User roles:** Captured approver receives reminders; Admin may configure policy.
- **Expected behavior / acceptance criteria:** Send bounded, timezone-aware reminders only for still-actionable expenses; stop after decision or deactivation; avoid duplicate notifications.
- **Data-model impact:** Reuse persisted Notification; add reminder schedule/state only when a scheduler is selected. Redis is not a prerequisite.
- **Security implications:** Re-check tenant, approver, status, and notification preferences at send time; never include sensitive receipt details in notification text.
- **Testing requirements:** Timezone and due-time behavior; status change before send; duplicate job; inactive user; tenant scoping; opt-out and audit behavior.
- **Priority:** C — future; do not implement now.

### C5. Advanced expense policies

- **Business problem:** Larger organizations need richer controls than the initial single-level approval flow.
- **User roles:** Admin configures; employees receive clear submission guidance; reviewers handle exceptions.
- **Expected behavior / acceptance criteria:** Define versioned policies with explainable outcomes, effective dates, and an appeal/exception path before considering automated enforcement.
- **Data-model impact:** Add versioned policy rules and evaluation snapshots only after specific rules are approved. Preserve the current one-level workflow until then.
- **Security implications:** Tenant-scoped policy administration, deterministic evaluation, auditability, and no opaque auto-rejection.
- **Testing requirements:** Rule boundaries, policy versions, effective dates, explainable decisions, tenant isolation, and non-regression of the MVP workflow.
- **Priority:** C — future; do not implement now.

### C6. SaaS subscriptions and billing

- **Business problem:** Commercial release may require trials, plans, usage limits, invoices, and payments.
- **User roles:** Organization Admin manages billing; platform operators administer plans.
- **Expected behavior / acceptance criteria:** Future billing must not grant cross-tenant access and must handle subscription lifecycle, invoice status, and entitlement changes consistently.
- **Data-model impact:** Add organization-linked plan, subscription, trial, usage, invoice, and payment-provider references in a separate reviewed design. No billing model or payment processing is in the current MVP.
- **Security implications:** Payment provider tokens only; never store raw card data. Enforce platform/tenant authorization, webhook signature validation, idempotency, and least privilege.
- **Testing requirements:** Webhook replay, duplicate events, entitlement transitions, trial expiry, tenant isolation, invoice reconciliation, and payment failure.
- **Priority:** C — future; do not implement now.
