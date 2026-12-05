-- Employees remain assigned to their captured manager. Manager and Admin
-- submitters can route a request to an independent active reviewer.
CREATE OR REPLACE FUNCTION spendpivot_validate_expense_approver()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  submitter_manager_id UUID;
  submitter_role "UserRole";
  approver_role "UserRole";
  approver_status "UserStatus";
BEGIN
  IF TG_OP = 'UPDATE' AND NEW."approverId" <> OLD."approverId" THEN
    RAISE EXCEPTION 'Captured expense approver cannot be changed';
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT "role", "managerId" INTO submitter_role, submitter_manager_id
    FROM "User" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."submitterId";

    SELECT "role", "status" INTO approver_role, approver_status
    FROM "User" WHERE "organizationId" = NEW."organizationId" AND "id" = NEW."approverId";

    IF approver_role IS DISTINCT FROM 'MANAGER' AND approver_role IS DISTINCT FROM 'ADMIN' THEN
      RAISE EXCEPTION 'Expense approver must be a manager or admin in the same organization';
    END IF;
    IF approver_status IS DISTINCT FROM 'ACTIVE' THEN
      RAISE EXCEPTION 'Expense approver must be active';
    END IF;
    IF NEW."approverId" = NEW."submitterId" THEN
      RAISE EXCEPTION 'Expense submitter cannot approve their own expense';
    END IF;

    IF submitter_role = 'EMPLOYEE' THEN
      IF submitter_manager_id IS NOT NULL AND approver_role = 'MANAGER' AND submitter_manager_id <> NEW."approverId" THEN
        RAISE EXCEPTION 'Employee expense must be assigned to the submitter manager';
      END IF;
      IF submitter_manager_id IS NOT NULL AND approver_role = 'ADMIN' THEN
        RAISE EXCEPTION 'Use the assigned manager when one exists';
      END IF;
      IF submitter_manager_id IS NULL AND approver_role <> 'ADMIN' THEN
        RAISE EXCEPTION 'Employees without a manager require an Admin approver';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;
