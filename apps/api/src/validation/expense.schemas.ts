import { z } from "zod";

const uuid = z.string().uuid();
export const expenseInputSchema = z.object({
  categoryId: uuid,
  merchant: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(2000),
  amount: z.string().trim().regex(/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/).refine((value) => !/^0(?:\.0{1,2})?$/.test(value), "Amount must be greater than zero."),
  currency: z.literal("INR"),
  expenseDate: z.coerce.date(),
});
export const editExpenseSchema = expenseInputSchema.extend({ expectedVersion: z.number().int().positive() });
export const reviewSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  remarks: z.string().trim().max(2000).optional(),
  expectedVersion: z.number().int().positive(),
}).superRefine((value, context) => {
  if (value.decision === "REJECTED" && !value.remarks) context.addIssue({ code: "custom", path: ["remarks"], message: "Add a reason when requesting changes." });
});
