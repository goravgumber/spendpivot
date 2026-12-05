-- Snapshot the reviewer's role so historical decisions remain interpretable
-- if the account role changes later. Preserve any existing review rows.
ALTER TABLE "ExpenseReview" ADD COLUMN "reviewerRole" "UserRole";
UPDATE "ExpenseReview" AS review
SET "reviewerRole" = reviewer."role"
FROM "User" AS reviewer
WHERE reviewer."organizationId" = review."organizationId"
  AND reviewer."id" = review."reviewerId";
ALTER TABLE "ExpenseReview" ALTER COLUMN "reviewerRole" SET NOT NULL;

CREATE TRIGGER "ExpenseReview_no_update_delete"
BEFORE UPDATE OR DELETE ON "ExpenseReview"
FOR EACH ROW EXECUTE FUNCTION spendpivot_prevent_audit_mutation();

CREATE TRIGGER "ExpenseReview_no_truncate"
BEFORE TRUNCATE ON "ExpenseReview"
FOR EACH STATEMENT EXECUTE FUNCTION spendpivot_prevent_audit_mutation();
