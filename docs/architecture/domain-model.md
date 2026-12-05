# SpendPivot domain model

SpendPivot is a multi-tenant expense workflow. An organization is the isolation root; each user belongs to exactly one organization in the initial product.

```mermaid
erDiagram
  ORGANIZATION ||--o{ USER : contains
  USER o|--o{ USER : manages
  ORGANIZATION ||--o{ EXPENSE_CATEGORY : defines
  ORGANIZATION ||--o{ EXPENSE : owns
  USER ||--o{ EXPENSE : submits
  USER ||--o{ EXPENSE : is_captured_approver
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
- An Expense stores its submitter, category, and approver captured at submission. Deactivated users remain referenced for historical records.
- An Expense has zero or more receipts, review actions, and immutable edit snapshots. Receipt keys are private object-storage keys, not public URLs.
- A review is unique for an expense version. Rejection remarks are mandatory. A new edit increments both the expense concurrency version and edit revision.
- Notifications are durable rows; Socket.IO delivery is only a fast signal to refresh them.
- AuditLog is append-only through a PostgreSQL trigger and should also use an application database role without update/delete privileges in deployment.

The organization's future billing plan, trial dates, usage limits, invoices, branding, and integration settings can be added as organization-associated commercial modules. They are not part of this database foundation.
