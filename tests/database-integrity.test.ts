import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";

const database = new PGlite();
const baseMigrationUrl = new URL("../prisma/migrations/20261205000000_database_foundation/migration.sql", import.meta.url);
const authMigrationUrl = new URL("../prisma/migrations/20261205120000_authentication_sessions/migration.sql", import.meta.url);
const mvpConstraintsMigrationUrl = new URL("../prisma/migrations/20261205130000_mvp_constraints/migration.sql", import.meta.url);
const independentApproversMigrationUrl = new URL("../prisma/migrations/20261205140000_independent_approvers/migration.sql", import.meta.url);
const reviewSnapshotMigrationUrl = new URL("../prisma/migrations/20261205150000_review_role_snapshot/migration.sql", import.meta.url);
await database.exec(await readFile(baseMigrationUrl, "utf8"));
await database.exec(await readFile(authMigrationUrl, "utf8"));
await database.exec(await readFile(mvpConstraintsMigrationUrl, "utf8"));
await database.exec(await readFile(independentApproversMigrationUrl, "utf8"));
await database.exec(await readFile(reviewSnapshotMigrationUrl, "utf8"));
after(() => database.close());

test("migration enforces tenant-consistent relationships and append-only audit", async () => {
  const organizationA = randomUUID();
  const organizationB = randomUUID();
  const adminA = randomUUID();
  const adminB = randomUUID();
  const employeeA = randomUUID();
  const employeeB = randomUUID();
  const managerA = randomUUID();
  const managerB = randomUUID();
  const categoryA = randomUUID();
  const categoryB = randomUUID();

  await database.query("BEGIN");
  try {
    await database.query(
      'INSERT INTO "Organization" ("id", "name", "slug", "updatedAt") VALUES ($1, $2, $3, now()), ($4, $5, $6, now())',
      [organizationA, "Tenant A", `tenant-a-${organizationA}`, organizationB, "Tenant B", `tenant-b-${organizationB}`],
    );
    await database.query(
      'INSERT INTO "User" ("id", "organizationId", "email", "displayName", "role", "status", "updatedAt") VALUES ($1, $2, $3, $4, \'ADMIN\', \'ACTIVE\', now()), ($5, $6, $7, $8, \'ADMIN\', \'ACTIVE\', now()), ($9, $2, $10, $11, \'MANAGER\', \'ACTIVE\', now()), ($12, $2, $13, $14, \'EMPLOYEE\', \'ACTIVE\', now()), ($15, $6, $16, $17, \'EMPLOYEE\', \'ACTIVE\', now())',
      [adminA, organizationA, `admin-a-${organizationA}@test.invalid`, "Admin A", adminB, organizationB, `admin-b-${organizationB}@test.invalid`, "Admin B", managerA, `manager-${organizationA}@test.invalid`, "Manager A", employeeA, `employee-a-${organizationA}@test.invalid`, "Employee A", employeeB, `employee-b-${organizationB}@test.invalid`, "Employee B"],
    );
    await database.query(
      'INSERT INTO "User" ("id", "organizationId", "email", "displayName", "role", "status", "updatedAt") VALUES ($1, $2, $3, \'Manager B\', \'MANAGER\', \'ACTIVE\', now())',
      [managerB, organizationB, `manager-${organizationB}@test.invalid`],
    );
    await database.query(
      'INSERT INTO "ExpenseCategory" ("id", "organizationId", "name", "slug", "updatedAt") VALUES ($1, $2, \'Travel\', \'travel\', now()), ($3, $4, \'Travel\', \'travel\', now())',
      [categoryA, organizationA, categoryB, organizationB],
    );
    await database.query('UPDATE "User" SET "managerId" = $1 WHERE "id" = $2', [managerA, employeeA]);

    await database.query("SAVEPOINT manager_lifecycle");
    await assert.rejects(
      database.query('UPDATE "User" SET "status" = \'DEACTIVATED\' WHERE "id" = $1', [managerA]),
      "a manager with reports cannot be deactivated before reassignment",
    );
    await database.query("ROLLBACK TO SAVEPOINT manager_lifecycle");

    await database.query("SAVEPOINT cross_tenant_manager");
    await assert.rejects(
      database.query(
        'INSERT INTO "User" ("id", "organizationId", "email", "displayName", "role", "status", "managerId", "updatedAt") VALUES ($1, $2, $3, \'Cross tenant report\', \'EMPLOYEE\', \'ACTIVE\', $4, now())',
        [randomUUID(), organizationA, `bad-manager-${organizationA}@test.invalid`, managerB],
      ),
      "cross-organization manager references must be rejected",
    );
    await database.query("ROLLBACK TO SAVEPOINT cross_tenant_manager");

    await database.query("SAVEPOINT cross_tenant_expense_category");
    await assert.rejects(
      database.query(
        'INSERT INTO "Expense" ("id", "organizationId", "submitterId", "approverId", "categoryId", "merchant", "description", "amount", "currency", "expenseDate", "updatedAt") VALUES ($1, $2, $3, $4, $5, \'Shop\', \'Test expense\', 12.50, \'INR\', CURRENT_DATE, now())',
        [randomUUID(), organizationA, employeeA, managerA, categoryB],
      ),
      "cross-organization expense category references must be rejected",
    );
    await database.query("ROLLBACK TO SAVEPOINT cross_tenant_expense_category");

    const expenseId = randomUUID();
    await database.query(
      'INSERT INTO "Expense" ("id", "organizationId", "submitterId", "approverId", "categoryId", "merchant", "description", "amount", "currency", "expenseDate", "updatedAt") VALUES ($1, $2, $3, $4, $5, \'Shop\', \'Valid test expense\', 12.50, \'INR\', CURRENT_DATE, now())',
      [expenseId, organizationA, employeeA, managerA, categoryA],
    );
    await database.query("SAVEPOINT inr_only");
    await assert.rejects(
      database.query(
        'INSERT INTO "Expense" ("id", "organizationId", "submitterId", "approverId", "categoryId", "merchant", "description", "amount", "currency", "expenseDate", "updatedAt") VALUES ($1, $2, $3, $4, $5, \'Shop\', \'Non-INR expense\', 12.50, \'USD\', CURRENT_DATE, now())',
        [randomUUID(), organizationA, employeeA, managerA, categoryA],
      ),
      "MVP expense currency must be INR",
    );
    await database.query("ROLLBACK TO SAVEPOINT inr_only");

    await database.query("SAVEPOINT rejection_requires_remarks");
    await assert.rejects(
      database.query(
        'INSERT INTO "ExpenseReview" ("id", "organizationId", "expenseId", "reviewerId", "reviewerRole", "expenseVersion", "decision") VALUES ($1, $2, $3, $4, \'MANAGER\', 1, \'REJECTED\')',
        [randomUUID(), organizationA, expenseId, managerA],
      ),
      "rejection without remarks must be rejected",
    );
    await database.query("ROLLBACK TO SAVEPOINT rejection_requires_remarks");

    await database.query(
      'INSERT INTO "ExpenseReview" ("id", "organizationId", "expenseId", "reviewerId", "reviewerRole", "expenseVersion", "decision", "remarks") VALUES ($1, $2, $3, $4, \'MANAGER\', 1, \'APPROVED\', \'Looks good\')',
      [randomUUID(), organizationA, expenseId, managerA],
    );
    const reviewId = randomUUID();
    await database.query(
      'INSERT INTO "ExpenseReview" ("id", "organizationId", "expenseId", "reviewerId", "reviewerRole", "expenseVersion", "decision", "remarks") VALUES ($1, $2, $3, $4, \'MANAGER\', 2, \'APPROVED\', \'Final decision\')',
      [reviewId, organizationA, expenseId, managerA],
    );
    await database.query("SAVEPOINT review_is_immutable");
    await assert.rejects(database.query('UPDATE "ExpenseReview" SET "remarks" = \'Overwritten\' WHERE "id" = $1', [reviewId]), "review decisions are append-only");
    await database.query("ROLLBACK TO SAVEPOINT review_is_immutable");
    await database.query("SAVEPOINT unique_review_per_version");
    await assert.rejects(
      database.query(
        'INSERT INTO "ExpenseReview" ("id", "organizationId", "expenseId", "reviewerId", "reviewerRole", "expenseVersion", "decision", "remarks") VALUES ($1, $2, $3, $4, \'MANAGER\', 1, \'APPROVED\', \'Duplicate\')',
        [randomUUID(), organizationA, expenseId, managerA],
      ),
      "a second review for the same expense version must be rejected",
    );
    await database.query("ROLLBACK TO SAVEPOINT unique_review_per_version");

    const editId = randomUUID();
    await database.query(
      'INSERT INTO "ExpenseEditHistory" ("id", "organizationId", "expenseId", "editorId", "revision", "before", "after") VALUES ($1, $2, $3, $4, 1, $5::jsonb, $6::jsonb)',
      [editId, organizationA, expenseId, employeeA, JSON.stringify({ amount: 12.5 }), JSON.stringify({ amount: 13.5 })],
    );
    await database.query("SAVEPOINT edit_history_is_immutable");
    await assert.rejects(
      database.query('UPDATE "ExpenseEditHistory" SET "after" = \'{}\'::jsonb WHERE "id" = $1', [editId]),
      "expense edit history updates must be rejected",
    );
    await database.query("ROLLBACK TO SAVEPOINT edit_history_is_immutable");

    await database.query("SAVEPOINT cross_tenant_notification");
    await assert.rejects(
      database.query(
        'INSERT INTO "Notification" ("id", "organizationId", "recipientId", "type", "title", "body") VALUES ($1, $2, $3, \'EXPENSE_SUBMITTED\', \'Test\', \'Test notification\')',
        [randomUUID(), organizationA, employeeB],
      ),
      "cross-organization notification recipients must be rejected",
    );
    await database.query("ROLLBACK TO SAVEPOINT cross_tenant_notification");

    await database.query("SAVEPOINT cross_tenant_session");
    await assert.rejects(
      database.query(
        'INSERT INTO "Session" ("id", "organizationId", "userId", "refreshTokenHash", "csrfTokenHash", "expiresAt") VALUES ($1, $2, $3, $4, $5, now() + interval \'1 day\')',
        [randomUUID(), organizationA, employeeB, "1".repeat(64), "2".repeat(64)],
      ),
      "session user must belong to the session organization",
    );
    await database.query("ROLLBACK TO SAVEPOINT cross_tenant_session");

    const auditId = randomUUID();
    await database.query(
      'INSERT INTO "AuditLog" ("id", "organizationId", "actorId", "action", "entityType") VALUES ($1, $2, $3, \'TEST\', \'Test\')',
      [auditId, organizationA, adminA],
    );
    await database.query("SAVEPOINT audit_is_append_only");
    await assert.rejects(
      database.query('UPDATE "AuditLog" SET "action" = \'CHANGED\' WHERE "id" = $1', [auditId]),
      "audit updates must be rejected",
    );
    await database.query("ROLLBACK TO SAVEPOINT audit_is_append_only");
  } finally {
    await database.query("ROLLBACK");
  }
});
