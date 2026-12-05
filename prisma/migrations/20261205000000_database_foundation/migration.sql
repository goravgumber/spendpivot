-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "OrganizationStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'CLOSED');

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'MANAGER', 'EMPLOYEE');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('INVITED', 'ACTIVE', 'DEACTIVATED');

-- CreateEnum
CREATE TYPE "ExpenseStatus" AS ENUM ('PENDING_APPROVAL', 'EDITED', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('EXPENSE_SUBMITTED', 'EXPENSE_EDITED', 'EXPENSE_APPROVED', 'EXPENSE_REJECTED', 'MANAGER_ASSIGNED');

-- CreateTable
CREATE TABLE "Organization" (
    "id" UUID NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "status" "OrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "displayName" VARCHAR(160) NOT NULL,
    "role" "UserRole" NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'INVITED',
    "managerId" UUID,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    "deactivatedAt" TIMESTAMPTZ(6),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseCategory" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ExpenseCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "submitterId" UUID NOT NULL,
    "approverId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "merchant" VARCHAR(160) NOT NULL,
    "description" VARCHAR(2000) NOT NULL,
    "amount" DECIMAL(18,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "expenseDate" DATE NOT NULL,
    "status" "ExpenseStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "version" INTEGER NOT NULL DEFAULT 1,
    "editRevision" INTEGER NOT NULL DEFAULT 0,
    "submittedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseReview" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "expenseId" UUID NOT NULL,
    "reviewerId" UUID NOT NULL,
    "expenseVersion" INTEGER NOT NULL,
    "decision" "ReviewDecision" NOT NULL,
    "remarks" VARCHAR(2000),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseReview_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseEditHistory" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "expenseId" UUID NOT NULL,
    "editorId" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "before" JSONB NOT NULL,
    "after" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseEditHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpenseAttachment" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "expenseId" UUID NOT NULL,
    "storageKey" VARCHAR(512) NOT NULL,
    "originalName" VARCHAR(255) NOT NULL,
    "contentType" VARCHAR(127) NOT NULL,
    "sizeBytes" BIGINT NOT NULL,
    "uploadedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExpenseAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "recipientId" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "body" VARCHAR(1000) NOT NULL,
    "resourceType" VARCHAR(60),
    "resourceId" UUID,
    "readAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "actorId" UUID,
    "action" VARCHAR(100) NOT NULL,
    "entityType" VARCHAR(80) NOT NULL,
    "entityId" UUID,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE INDEX "User_organizationId_role_status_idx" ON "User"("organizationId", "role", "status");

-- CreateIndex
CREATE INDEX "User_organizationId_managerId_status_idx" ON "User"("organizationId", "managerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "User_organizationId_id_key" ON "User"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "User_organizationId_email_key" ON "User"("organizationId", "email");

-- CreateIndex
CREATE INDEX "ExpenseCategory_organizationId_isActive_name_idx" ON "ExpenseCategory"("organizationId", "isActive", "name");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseCategory_organizationId_id_key" ON "ExpenseCategory"("organizationId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseCategory_organizationId_slug_key" ON "ExpenseCategory"("organizationId", "slug");

-- CreateIndex
CREATE INDEX "Expense_organizationId_status_submittedAt_idx" ON "Expense"("organizationId", "status", "submittedAt");

-- CreateIndex
CREATE INDEX "Expense_organizationId_submitterId_createdAt_idx" ON "Expense"("organizationId", "submitterId", "createdAt");

-- CreateIndex
CREATE INDEX "Expense_organizationId_approverId_status_submittedAt_idx" ON "Expense"("organizationId", "approverId", "status", "submittedAt");

-- CreateIndex
CREATE INDEX "Expense_organizationId_categoryId_expenseDate_idx" ON "Expense"("organizationId", "categoryId", "expenseDate");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_organizationId_id_key" ON "Expense"("organizationId", "id");

-- CreateIndex
CREATE INDEX "ExpenseReview_organizationId_reviewerId_createdAt_idx" ON "ExpenseReview"("organizationId", "reviewerId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseReview_organizationId_expenseId_expenseVersion_key" ON "ExpenseReview"("organizationId", "expenseId", "expenseVersion");

-- CreateIndex
CREATE INDEX "ExpenseEditHistory_organizationId_expenseId_createdAt_idx" ON "ExpenseEditHistory"("organizationId", "expenseId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseEditHistory_organizationId_expenseId_revision_key" ON "ExpenseEditHistory"("organizationId", "expenseId", "revision");

-- CreateIndex
CREATE INDEX "ExpenseAttachment_organizationId_expenseId_uploadedAt_idx" ON "ExpenseAttachment"("organizationId", "expenseId", "uploadedAt");

-- CreateIndex
CREATE UNIQUE INDEX "ExpenseAttachment_organizationId_storageKey_key" ON "ExpenseAttachment"("organizationId", "storageKey");

-- CreateIndex
CREATE INDEX "Notification_organizationId_recipientId_readAt_createdAt_idx" ON "Notification"("organizationId", "recipientId", "readAt", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_createdAt_idx" ON "AuditLog"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_entityType_entityId_createdAt_idx" ON "AuditLog"("organizationId", "entityType", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_organizationId_actorId_createdAt_idx" ON "AuditLog"("organizationId", "actorId", "createdAt");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_organizationId_managerId_fkey" FOREIGN KEY ("organizationId", "managerId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseCategory" ADD CONSTRAINT "ExpenseCategory_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_organizationId_submitterId_fkey" FOREIGN KEY ("organizationId", "submitterId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_organizationId_approverId_fkey" FOREIGN KEY ("organizationId", "approverId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expense" ADD CONSTRAINT "Expense_organizationId_categoryId_fkey" FOREIGN KEY ("organizationId", "categoryId") REFERENCES "ExpenseCategory"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseReview" ADD CONSTRAINT "ExpenseReview_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseReview" ADD CONSTRAINT "ExpenseReview_organizationId_expenseId_fkey" FOREIGN KEY ("organizationId", "expenseId") REFERENCES "Expense"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseReview" ADD CONSTRAINT "ExpenseReview_organizationId_reviewerId_fkey" FOREIGN KEY ("organizationId", "reviewerId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseEditHistory" ADD CONSTRAINT "ExpenseEditHistory_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseEditHistory" ADD CONSTRAINT "ExpenseEditHistory_organizationId_expenseId_fkey" FOREIGN KEY ("organizationId", "expenseId") REFERENCES "Expense"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseEditHistory" ADD CONSTRAINT "ExpenseEditHistory_organizationId_editorId_fkey" FOREIGN KEY ("organizationId", "editorId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseAttachment" ADD CONSTRAINT "ExpenseAttachment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpenseAttachment" ADD CONSTRAINT "ExpenseAttachment_organizationId_expenseId_fkey" FOREIGN KEY ("organizationId", "expenseId") REFERENCES "Expense"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_organizationId_recipientId_fkey" FOREIGN KEY ("organizationId", "recipientId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_organizationId_actorId_fkey" FOREIGN KEY ("organizationId", "actorId") REFERENCES "User"("organizationId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Domain checks that complement the Prisma data model.
ALTER TABLE "User"
  ADD CONSTRAINT "User_manager_not_self_check" CHECK ("managerId" IS NULL OR "managerId" <> "id"),
  ADD CONSTRAINT "User_only_employees_have_managers_check" CHECK ("managerId" IS NULL OR "role" = 'EMPLOYEE');

ALTER TABLE "Expense"
  ADD CONSTRAINT "Expense_amount_positive_check" CHECK ("amount" > 0),
  ADD CONSTRAINT "Expense_version_positive_check" CHECK ("version" > 0),
  ADD CONSTRAINT "Expense_revision_nonnegative_check" CHECK ("editRevision" >= 0),
  ADD CONSTRAINT "Expense_currency_iso_code_check" CHECK ("currency" ~ '^[A-Z]{3}$');

ALTER TABLE "ExpenseReview"
  ADD CONSTRAINT "ExpenseReview_rejection_requires_remarks_check"
  CHECK ("decision" <> 'REJECTED' OR length(btrim(COALESCE("remarks", ''))) > 0);

ALTER TABLE "ExpenseEditHistory"
  ADD CONSTRAINT "ExpenseEditHistory_revision_positive_check" CHECK ("revision" > 0);

ALTER TABLE "ExpenseAttachment"
  ADD CONSTRAINT "ExpenseAttachment_size_positive_check" CHECK ("sizeBytes" > 0);

-- A user can be assigned only to a same-organization manager. The compound FK
-- supplies tenant isolation; this trigger also validates the manager role.
CREATE OR REPLACE FUNCTION spendpivot_validate_manager_assignment()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  assigned_manager_role "UserRole";
  assigned_manager_status "UserStatus";
BEGIN
  IF NEW."managerId" IS NOT NULL THEN
    IF NEW."role" <> 'EMPLOYEE' THEN
      RAISE EXCEPTION 'Only employees may have a manager assigned';
    END IF;

    SELECT "role", "status" INTO assigned_manager_role, assigned_manager_status
    FROM "User"
    WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."managerId"
    FOR KEY SHARE;

    IF assigned_manager_role IS DISTINCT FROM 'MANAGER' THEN
      RAISE EXCEPTION 'Assigned manager must be a manager in the same organization';
    END IF;

    IF assigned_manager_status = 'DEACTIVATED' THEN
      RAISE EXCEPTION 'A deactivated manager cannot receive new assignments';
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD."role" = 'MANAGER'
     AND (NEW."role" <> 'MANAGER' OR NEW."status" = 'DEACTIVATED')
     AND EXISTS (
       SELECT 1 FROM "User" report
       WHERE report."organizationId" = OLD."organizationId" AND report."managerId" = OLD."id"
     ) THEN
    RAISE EXCEPTION 'A manager with assigned employees cannot change role';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "User_manager_assignment_validate"
BEFORE INSERT OR UPDATE OF "organizationId", "managerId", "role", "status"
ON "User"
FOR EACH ROW EXECUTE FUNCTION spendpivot_validate_manager_assignment();

-- Captured approvers are immutable snapshots. The assigned manager is captured
-- at submission; an organization Admin is the fallback when no manager exists.
CREATE OR REPLACE FUNCTION spendpivot_validate_expense_approver()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  submitter_manager_id UUID;
  approver_role "UserRole";
BEGIN
  IF TG_OP = 'UPDATE' AND NEW."approverId" <> OLD."approverId" THEN
    RAISE EXCEPTION 'Captured expense approver cannot be changed';
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT "managerId" INTO submitter_manager_id
    FROM "User" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."submitterId";

    SELECT "role" INTO approver_role
    FROM "User" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."approverId";

    IF approver_role IS DISTINCT FROM 'MANAGER' AND approver_role IS DISTINCT FROM 'ADMIN' THEN
      RAISE EXCEPTION 'Expense approver must be a manager or admin in the same organization';
    END IF;

    IF approver_role = 'MANAGER' AND submitter_manager_id IS DISTINCT FROM NEW."approverId" THEN
      RAISE EXCEPTION 'Manager approver must be the submitter assigned manager';
    END IF;

    IF approver_role = 'ADMIN' AND submitter_manager_id IS NOT NULL THEN
      RAISE EXCEPTION 'Use the assigned manager as approver when one exists';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "Expense_approver_snapshot_validate"
BEFORE INSERT OR UPDATE OF "approverId"
ON "Expense"
FOR EACH ROW EXECUTE FUNCTION spendpivot_validate_expense_approver();

-- Audit events are append-only, including protection against TRUNCATE.
CREATE OR REPLACE FUNCTION spendpivot_prevent_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog is append-only';
END;
$$;

CREATE TRIGGER "AuditLog_no_update_delete"
BEFORE UPDATE OR DELETE ON "AuditLog"
FOR EACH ROW EXECUTE FUNCTION spendpivot_prevent_audit_mutation();

CREATE TRIGGER "AuditLog_no_truncate"
BEFORE TRUNCATE ON "AuditLog"
FOR EACH STATEMENT EXECUTE FUNCTION spendpivot_prevent_audit_mutation();

CREATE TRIGGER "ExpenseEditHistory_no_update_delete"
BEFORE UPDATE OR DELETE ON "ExpenseEditHistory"
FOR EACH ROW EXECUTE FUNCTION spendpivot_prevent_audit_mutation();

CREATE TRIGGER "ExpenseEditHistory_no_truncate"
BEFORE TRUNCATE ON "ExpenseEditHistory"
FOR EACH STATEMENT EXECUTE FUNCTION spendpivot_prevent_audit_mutation();
