# Expense lifecycle

```mermaid
stateDiagram-v2
  [*] --> PENDING_APPROVAL: submit / capture approver
  PENDING_APPROVAL --> EDITED: employee edits / record revision
  EDITED --> EDITED: employee edits / record revision
  PENDING_APPROVAL --> APPROVED: authorized approver approves
  EDITED --> APPROVED: authorized approver approves
  PENDING_APPROVAL --> REJECTED: authorized approver rejects with remarks
  EDITED --> REJECTED: authorized approver rejects with remarks
  APPROVED --> [*]
  REJECTED --> [*]
```

## Submission

The authenticated user may submit their own expense. The server validates the category and manager within the authenticated organization, captures the approver ID, sets version 1 and `PENDING_APPROVAL`, then persists audit and notification rows in a single transaction. The browser never selects an approver or establishes the organization boundary.

## Edit

Only the expense owner may edit an undecided expense. The server requires the client's expected `version`; the conditional update must match that version and a `PENDING_APPROVAL` or `EDITED` state. Within one transaction, store before/after fields at the next unique edit revision, update expense data, set `EDITED`, and increment version. A stale version or terminal state is rejected without partial writes.

## Review

The captured approver can review an expense assigned to them. A Manager must be the submitter's assigned manager. An organization Admin can review any expense in that organization except their own submission. No user may approve their own expense. An expense submitted by a Manager or Admin must be assigned to an independent eligible reviewer; if the organization has no such reviewer, explain the requirement and do not permit an unreviewable submission. A reviewer must pass role, tenant, assignment, state, and version checks. A unique review per expense version prevents duplicate decisions. Rejections require non-empty remarks. Approval/rejection, immutable review row, audit record, and durable notifications commit together.

## Terminal outcomes

Approved and rejected expenses cannot be edited. Rejected expenses cannot be resubmitted as the same record; an employee submits a new expense. A deactivated submitter or approver remains visible in history, but cannot authenticate or take actions.
