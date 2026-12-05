import { randomUUID } from "node:crypto";
import { Router } from "express";
import multer from "multer";
import { getPrismaClient } from "../../../../src/db/client.js";
import { HttpError } from "../errors/http-error.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireCsrf } from "../middleware/csrf.js";
import { createReceiptDownloadUrl, deleteReceipt, isAllowedReceiptType, matchesReceiptSignature, uploadReceipt } from "../services/receipt-storage.js";
import { z } from "zod";
import { requirePasswordChangeComplete } from "../middleware/require-password-change-complete.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } });
router.use(authenticate, requirePasswordChangeComplete);

async function authorizedExpense(expenseId: string, context: { userId: string; organizationId: string; role: "ADMIN" | "MANAGER" | "EMPLOYEE" }) {
  const expense = await getPrismaClient().expense.findFirst({ where: {
    id: expenseId, organizationId: context.organizationId,
    ...(context.role === "ADMIN" ? {} : context.role === "MANAGER" ? { OR: [{ submitterId: context.userId }, { approverId: context.userId }] } : { submitterId: context.userId }),
  }, select: { id: true, submitterId: true, status: true } });
  if (!expense) throw new HttpError(404, "NOT_FOUND", "The requested expense was not found.");
  return expense;
}

router.post("/expenses/:id/receipt", requireCsrf, upload.single("receipt"), async (request, response) => {
  const expenseId = z.string().uuid().parse(request.params.id);
  const expense = await authorizedExpense(expenseId, request.auth!);
  if (request.auth!.userId !== expense.submitterId) throw new HttpError(403, "FORBIDDEN", "Only the expense submitter may upload a receipt.");
  if (!["PENDING_APPROVAL", "EDITED"].includes(expense.status)) throw new HttpError(409, "EXPENSE_LOCKED", "Approved or rejected expenses cannot be changed.");
  const file = request.file;
  if (!file) throw new HttpError(400, "RECEIPT_REQUIRED", "Choose a receipt file to upload.");
  if (!isAllowedReceiptType(file.mimetype)) throw new HttpError(415, "UNSUPPORTED_RECEIPT_TYPE", "Use a PDF, JPEG, PNG, or WebP receipt.");
  if (!matchesReceiptSignature(file.mimetype, file.buffer)) throw new HttpError(415, "INVALID_RECEIPT_CONTENT", "The receipt content does not match its file type.");
  const extension = ({ "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as Record<string, string>)[file.mimetype];
  const storageKey = `${request.auth!.organizationId}/${expense.id}/${randomUUID()}.${extension}`;
  const originalName = file.originalname.replace(/[\\/\0-\x1f\x7f]/g, "_").trim().slice(0, 255) || `receipt.${extension}`;
  await uploadReceipt(storageKey, file);
  try {
    const attachment = await getPrismaClient().$transaction(async (tx) => {
      // Serialize receipt metadata creation with review/edit transitions. The
      // initial authorization happened before the object upload, which may be
      // slow enough for the expense to become terminal in the meantime.
      // Acquire locks in the same tenant-then-expense order used by review to
      // avoid a lock-order deadlock when upload and approval overlap.
      await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${request.auth!.organizationId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "Expense" WHERE "organizationId" = ${request.auth!.organizationId}::uuid AND "id" = ${expense.id}::uuid FOR UPDATE`;
      const current = await tx.expense.findFirst({ where: { id: expense.id, organizationId: request.auth!.organizationId }, select: { submitterId: true, status: true } });
      if (!current) throw new HttpError(404, "NOT_FOUND", "The requested expense was not found.");
      if (current.submitterId !== request.auth!.userId) throw new HttpError(403, "FORBIDDEN", "Only the expense submitter may upload a receipt.");
      if (!["PENDING_APPROVAL", "EDITED"].includes(current.status)) throw new HttpError(409, "EXPENSE_LOCKED", "Approved or rejected expenses cannot be changed.");
      const row = await tx.expenseAttachment.create({ data: { organizationId: request.auth!.organizationId, expenseId: expense.id, storageKey, originalName, contentType: file.mimetype, sizeBytes: BigInt(file.size) } });
      await tx.auditLog.create({ data: { organizationId: request.auth!.organizationId, actorId: request.auth!.userId, action: "RECEIPT_UPLOADED", entityType: "ExpenseAttachment", entityId: row.id, metadata: { expenseId: expense.id, sizeBytes: file.size } } });
      return row;
    });
    response.status(201).json({ attachment: { id: attachment.id, originalName: attachment.originalName, contentType: attachment.contentType, sizeBytes: attachment.sizeBytes.toString(), uploadedAt: attachment.uploadedAt } });
  } catch (error) {
    await deleteReceipt(storageKey).catch(() => undefined);
    throw error;
  }
});

router.get("/:id/signed-url", async (request, response) => {
  const attachmentId = z.string().uuid().parse(request.params.id);
  const attachment = await getPrismaClient().expenseAttachment.findFirst({ where: { id: attachmentId, organizationId: request.auth!.organizationId }, select: { id: true, expenseId: true, storageKey: true } });
  if (!attachment) throw new HttpError(404, "NOT_FOUND", "The requested receipt was not found.");
  await authorizedExpense(attachment.expenseId, request.auth!);
  const url = await createReceiptDownloadUrl(attachment.storageKey);
  await getPrismaClient().auditLog.create({ data: { organizationId: request.auth!.organizationId, actorId: request.auth!.userId, action: "RECEIPT_LINK_CREATED", entityType: "ExpenseAttachment", entityId: attachment.id } });
  response.json({ url, expiresIn: 300 });
});
export { router as attachmentsRouter };
