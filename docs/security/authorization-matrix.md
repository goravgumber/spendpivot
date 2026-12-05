# Authorization matrix

This matrix is the policy target for protected APIs. The database foundation alone does not implement the API layer. All decisions must use the authenticated user's stored role and organization; request parameters cannot grant roles or change tenant scope.

| Action | Admin | Manager | Employee |
|---|---|---|---|
| View organization users and categories | Own organization | No admin roster access | No admin roster access |
| Invite users / change roles | Own organization | No | No |
| Assign/change employee manager | Own organization | No | No |
| View expenses | Any in own organization | Assigned employees only | Own expenses only |
| Submit expense | Own expense | Own expense | Own expense |
| Edit before decision | Own organization's pending/edited expenses under admin policy | Own expenses | Own pending/edited expenses |
| Review expense | Any in own organization | Assigned employee's expense only | No |
| View notifications | Own inbox in own organization | Own inbox in own organization | Own inbox in own organization |
| Download receipt | Only after scoped parent expense authorization | Only after assigned-employee authorization | Own expense only |
| View audit history | Own organization | No by default | No |

Implementation requirements:

- Resolve `organizationId`, `userId`, and role from a verified server-side session/token and database user record.
- Add organization scope to every Prisma query and mutation. For employees, also scope expenses by `submitterId`; for managers, scope by captured approver and assigned employee relationship.
- Treat submitted organization IDs, user IDs, approver IDs, role values, storage keys, and manager IDs as untrusted input.
- Use transactions and conditional versioned updates for edits/reviews. Only create notifications/audit events after a successful domain transition, in the same transaction.
- Issue short-lived signed attachment URLs only after checking the tenant-scoped parent expense. Keep the bucket private.
- Deactivate users rather than delete them. Restrict access immediately while retaining historical expense/review/audit references.
- Restrict audit writes to append operations; production application credentials must not have update/delete privileges.

Tenant isolation tests must cover cross-organization reads/mutations, cross-organization manager assignment and approval, forged organization parameters, employee-to-employee access, notification inboxes, and organization dashboard aggregates.
