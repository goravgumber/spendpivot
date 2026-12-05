# SpendPivot domain model

SpendPivot is a multi-tenant expense workflow. An organization is the isolation root; each user belongs to exactly one organization in the initial product.

```mermaid
erDiagram
  ORGANIZATION ||--o{ USER : contains
  ORGANIZATION ||--o{ SESSION : owns
  USER ||--o{ SESSION : authenticates
  USER o|--o{ USER : manages
  ORGANIZATION ||--o{ EXPENSE_CATEGORY : defines
  ORGANIZATION ||--o{ EXPENSE : owns
  USER ||--o{ EXPENSE : submits
  USER ||--o{ EXPENSE : is_captured_approver
  ORGANIZATION ||--o{ EXPENSE_REVIEW : scopes
  ORGANIZATION ||--o{ EXPENSE_EDIT_HISTORY : scopes
  ORGANIZATION ||--o{ EXPENSE_ATTACHMENT : scopes
  EXPENSE_CATEGORY ||--o{ EXPENSE : categorizes
  EXPENSE ||--o{ EXPENSE_REVIEW : has
  USER ||--o{ EXPENSE_REVIEW : performs
  EXPENSE ||--o{ EXPENSE_EDIT_HISTORY : records
  USER ||--o{ EXPENSE_EDIT_HISTORY : edits
  EXPENSE ||--o{ EXPENSE_ATTACHMENT : includes
  USER ||--o{ NOTIFICATION : receives
  ORGANIZATION ||--o{ NOTIFICATION : scopes
  ORGANIZATION ||--o{ AUDIT_LOG : scopes
  USER o|--o{ AUDIT_LOG : acts
```

`organizationId` is present on organization-owned rows, including dependent review, edit, and attachment records. Compound foreign keys pair the tenant ID with each referenced ID so a row cannot point to a parent or user from another organization. API authorization still must scope every read and write using the authenticated user's organization.

## Core relationships and rules

- An Organization has many users, categories, expenses, notifications, and audit events.
- A User belongs to one Organization. Roles are `ADMIN`, `MANAGER`, and `EMPLOYEE`; invitation/deactivation is modeled with user status rather than deleting users.
- A User may have one manager, and one manager may have many employee reports. The database validates same-organization references and manager/employee roles. The application must authorize assignment changes to an Admin in that organization.
- A Session stores only refresh-token and CSRF-token hashes. Its tenant/user pair must match; logout, password change, and account deactivation revoke sessions.
- An Expense stores its submitter, category, and approver captured at submission. Decimal values use exact strings at the API boundary and `numeric(18,2)` in PostgreSQL. The initial reporting currency is INR. Deactivated users remain referenced for historical records.
- Employee expenses are assigned to the active manager stored on the employee. Manager and Admin submissions are routed to an active independent Admin or Manager respectively; no submitter can review their own expense.
- An Expense has zero or more receipts, review actions, and immutable edit snapshots. Receipt keys are private object-storage keys, not public URLs.
- A review snapshots reviewer identity, reviewer role, decision, remarks, and timestamp. It is unique for an expense version and append-only. Rejection remarks are mandatory. A new edit increments both the expense concurrency version and edit revision.
- Notifications are durable rows; Socket.IO delivery is only a fast signal to refresh them.
- AuditLog and review/edit history are append-only through PostgreSQL triggers. Audit history is visible only to organization Admins. Deployment should use an application database role without update/delete privileges where practical.

## ER relationships

- An Organization owns Users, Sessions, ExpenseCategories, Expenses, ExpenseReviews, ExpenseEditHistory rows, ExpenseAttachments, Notifications, and AuditLogs.
- Users own their sessions and submitted expenses. The captured approver is a separate User relationship from the actual reviewer's identity.
- Each Expense has one category, one submitter, one captured approver, and zero or more review, edit, and attachment child rows.
- Notifications and audit entries are organization-scoped. Notifications additionally belong to one recipient; audit rows retain a nullable actor reference.

The organization's future billing plan, trial dates, usage limits, invoices, branding, and integration settings can be added as organization-associated commercial modules. They are not part of this database foundation.
