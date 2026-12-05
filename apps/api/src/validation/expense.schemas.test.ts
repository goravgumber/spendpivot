import assert from "node:assert/strict";
import test from "node:test";
import { expenseInputSchema } from "./expense.schemas.js";

const valid = { categoryId: "fbd40d5e-9bd7-4e40-8cde-df542cde2e91", merchant: "Railway", description: "Business travel", amount: "1250.00", currency: "INR", expenseDate: "2026-12-01" };
test("expense amount remains an exact decimal string at PostgreSQL precision", () => {
  assert.equal(expenseInputSchema.parse(valid).amount, "1250.00");
  assert.equal(expenseInputSchema.parse({ ...valid, amount: "9999999999999999.99" }).amount, "9999999999999999.99");
  for (const amount of [1250, "1e3", "0", "0.00", "1.999", "10000000000000000.00", "-1.00"]) {
    assert.equal(expenseInputSchema.safeParse({ ...valid, amount }).success, false, `reject ${String(amount)}`);
  }
  assert.equal(expenseInputSchema.safeParse({ ...valid, currency: "USD" }).success, false);
});
