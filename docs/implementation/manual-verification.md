# Manual MVP verification

This checklist is for hands-on verification in the local application. It does not replace the automated API and database suites.

## Open the app

- Web app: `http://localhost:5173`
- API: `http://localhost:4000`
- Use the Admin account already created for the Advaiya workspace.
- Demo Manager: `demo.manager.advaiya@spendpivot.test`
- Demo Employee 1: `demo.employee1.advaiya@spendpivot.test`
- Demo Employee 2: `demo.employee2.advaiya@spendpivot.test`
- The three demo accounts share the one-time password printed by `db:seed:workspace-demo`. The password is intentionally not stored in this repository.

## Employee workflow

- Sign in as Employee 1 and open the seeded pending expense.
- Edit the pending expense and confirm its status changes to `EDITED` and its prior values appear in history.
- Submit another expense using the same category, date, and amount as an existing Employee 1 expense. Confirm the duplicate notice links to the possible match and still lets you continue.
- Add a PDF or image receipt and open its preview from the expense detail.
- Sign in as Employee 2 and try to open Employee 1's expense detail URL. It should not expose the expense or its receipt.

## Manager and Admin workflow

- Sign in as the demo Manager. Confirm the edited Employee 1 expense is actionable and the Manager's own expense is not in their approval queue.
- Open the edited expense, review its edit history and receipt, then approve it. Confirm the decision and reviewer appear in history and the employee receives a notification.
- Try to decide the same expense again; the prior final decision should remain unchanged.
- Reject another pending expense without remarks and confirm a reason is required; then reject it with remarks and confirm the final decision is recorded.
- Confirm the approved and rejected expenses can no longer be edited by their submitters.
- Sign in as the Admin. Confirm the organization dashboard shows the seeded expense counts and amounts, including today's submissions, and that Activity contains the seeded audit events.
- Open the seeded rejected expense and confirm the reviewer, rejection remarks, and decision time are visible.
- In Team, confirm the demo employees are assigned to the demo Manager. Add a second Manager and reassign Employee 2; submit a new expense as Employee 2 and confirm it is routed to the new Manager. Existing requests retain their captured approver; the Admin can review them after reassignment.

## Tenant isolation

- Register a second workspace using a new organization name, slug, and email address.
- In the new workspace, use its Admin account to add a Manager and Employee, then assign the Employee to that Manager.
- Sign in as that Employee and submit an expense. Then sign out and return to the Advaiya Admin account.
- Confirm the second workspace's user, expense, notifications, analytics, and activity do not appear in Advaiya.
- If testing direct URLs, use an expense ID from the other workspace and confirm the request is denied without exposing its details.

## Receipt and responsive behavior

- Try an unsupported file type and a file larger than 10 MB; the API should reject both.
- Confirm authorized reviewers can open a receipt and unrelated employees cannot.
- Resize the browser to a narrow mobile width and verify the navigation, expense forms, detail history, and review actions remain usable.

When reporting a problem, include the role, page, action, and visible error. Do not include passwords, cookies, or service keys.
