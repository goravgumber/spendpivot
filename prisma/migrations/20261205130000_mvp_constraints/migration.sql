-- The first MVP reports all spend in INR. A future currency feature must add
-- explicit conversion/reporting semantics before widening this constraint.
ALTER TABLE "Expense"
ADD CONSTRAINT "Expense_currency_inr_check" CHECK ("currency" = 'INR');
