import { Router } from "express";
import { getPrismaClient } from "../../../../src/db/client.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireCsrf } from "../middleware/csrf.js";
import { HttpError } from "../errors/http-error.js";
import { editExpenseSchema, expenseInputSchema, reviewSchema } from "../validation/expense.schemas.js";
import { z } from "zod";
import { publishNotification } from "../services/realtime.js";
import { requirePasswordChangeComplete } from "../middleware/require-password-change-complete.js";

const router = Router();
const expenseIncludes = {
  submitter: { select: { id: true, displayName: true, email: true } },
  approver: { select: { id: true, displayName: true, email: true } },
  category: { select: { id: true, name: true } },
  reviews: { include: { reviewer: { select: { id: true, displayName: true } } }, orderBy: { createdAt: "desc" as const } },
  editHistory: { include: { editor: { select: { id: true, displayName: true } } }, orderBy: { revision: "desc" as const } },
  attachments: { select: { id: true, originalName: true, contentType: true, sizeBytes: true, uploadedAt: true } },
};

router.use(authenticate, requirePasswordChangeComplete);

router.get("/categories", async (request, response) => {
  const categories = await getPrismaClient().expenseCategory.findMany({ where: { organizationId: request.auth!.organizationId, isActive: true }, orderBy: { name: "asc" } });
  response.json({ categories });
});

router.get("/", async (request, response) => {
  const { userId, organizationId, role } = request.auth!;
  const filters = z.object({
    status: z.enum(["PENDING_APPROVAL", "EDITED", "APPROVED", "REJECTED"]).optional(),
    categoryId: z.string().uuid().optional(), employeeId: z.string().uuid().optional(), approverId: z.string().uuid().optional(),
    from: z.coerce.date().optional(), to: z.coerce.date().optional(), q: z.string().trim().max(160).optional(),
    page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().positive().max(100).default(25),
  }).parse(request.query);
  if (filters.from && filters.to && filters.from > filters.to) throw new HttpError(400, "INVALID_DATE_RANGE", "The start date must be before the end date.");
  const baseScope = role === "ADMIN" ? { organizationId }
    : role === "MANAGER" ? { organizationId, OR: [{ submitterId: userId }, { approverId: userId }] }
      : { organizationId, submitterId: userId };
  const where = {
    AND: [baseScope, {
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
      ...(filters.employeeId ? { submitterId: filters.employeeId } : {}),
      ...(filters.approverId ? { approverId: filters.approverId } : {}),
      ...(filters.from || filters.to ? { expenseDate: { ...(filters.from ? { gte: filters.from } : {}), ...(filters.to ? { lte: filters.to } : {}) } } : {}),
      ...(filters.q ? { OR: [{ merchant: { contains: filters.q, mode: "insensitive" as const } }, { description: { contains: filters.q, mode: "insensitive" as const } }] } : {}),
    }],
  };
  const [expenses, total] = await Promise.all([
    getPrismaClient().expense.findMany({ where, include: expenseIncludes, orderBy: { submittedAt: "desc" }, skip: (filters.page - 1) * filters.pageSize, take: filters.pageSize }),
    getPrismaClient().expense.count({ where }),
  ]);
  response.json({ expenses, pagination: { page: filters.page, pageSize: filters.pageSize, total, pageCount: Math.ceil(total / filters.pageSize) } });
});

router.post("/", requireCsrf, async (request, response) => {
  const input = expenseInputSchema.parse(request.body);
  const { userId, organizationId, role } = request.auth!;
  const prisma = getPrismaClient();
  const [submitter, category] = await Promise.all([
    prisma.user.findFirst({ where: { id: userId, organizationId }, select: { managerId: true } }),
    prisma.expenseCategory.findFirst({ where: { id: input.categoryId, organizationId, isActive: true }, select: { id: true } }),
  ]);
  if (!submitter) throw new HttpError(401, "UNAUTHENTICATED", "Sign in to continue.");
  if (!category) throw new HttpError(400, "INVALID_CATEGORY", "Choose an active category in your organization.");
  let approverId = submitter.managerId;
  if (role === "MANAGER" || role === "ADMIN") {
    const independentReviewerRole = role === "MANAGER" ? "ADMIN" : "MANAGER";
    const reviewer = await prisma.user.findFirst({ where: { organizationId, role: independentReviewerRole, status: "ACTIVE", id: { not: userId } }, orderBy: { createdAt: "asc" }, select: { id: true } });
    if (!reviewer) throw new HttpError(409, "INDEPENDENT_APPROVER_REQUIRED", "An active independent reviewer is required before you can submit an expense.");
    approverId = reviewer.id;
  }
  if (!approverId) throw new HttpError(409, "MANAGER_REQUIRED", "Ask your organization Admin to assign a manager before submitting.");
  const duplicateCandidates = await prisma.expense.findMany({
    where: { organizationId, submitterId: userId, categoryId: input.categoryId, amount: input.amount, expenseDate: input.expenseDate, status: { not: "REJECTED" } },
    select: { id: true, merchant: true, amount: true, currency: true, expenseDate: true, status: true }, take: 5,
  });
  const committed = await prisma.$transaction(async (tx) => {
    const created = await tx.expense.create({ data: {
      organizationId, submitterId: userId, approverId, categoryId: input.categoryId,
      merchant: input.merchant, description: input.description, amount: input.amount,
      currency: input.currency, expenseDate: input.expenseDate,
    } });
    const notification = await tx.notification.create({ data: { organizationId, recipientId: approverId, type: "EXPENSE_SUBMITTED", title: "Expense submitted", body: `${input.merchant} is ready for review.`, resourceType: "Expense", resourceId: created.id } });
    await tx.auditLog.create({ data: { organizationId, actorId: userId, action: "EXPENSE_SUBMITTED", entityType: "Expense", entityId: created.id, metadata: { amount: String(input.amount), currency: input.currency } } });
    return { expense: created, notification };
  });
  publishNotification(committed.notification);
  response.status(201).json({ expense: committed.expense, possibleDuplicates: duplicateCandidates });
});

router.get("/:id", async (request, response) => {
  const { userId, organizationId, role } = request.auth!;
  const expense = await getPrismaClient().expense.findFirst({ where: {
    id: z.string().uuid().parse(request.params.id), organizationId,
    ...(role === "ADMIN" ? {} : role === "MANAGER" ? { OR: [{ submitterId: userId }, { approverId: userId }] } : { submitterId: userId }),
  }, include: expenseIncludes });
  if (!expense) throw new HttpError(404, "NOT_FOUND", "The requested expense was not found.");
  response.json({ expense });
});

router.patch("/:id", requireCsrf, async (request, response) => {
  const input = editExpenseSchema.parse(request.body);
  const { userId, organizationId, role } = request.auth!;
  const prisma = getPrismaClient();
  const existing = await prisma.expense.findFirst({ where: { id: z.string().uuid().parse(request.params.id), organizationId, submitterId: userId }, include: { category: true } });
  if (!existing) throw new HttpError(404, "NOT_FOUND", "The requested expense was not found.");
  if (!["PENDING_APPROVAL", "EDITED"].includes(existing.status)) throw new HttpError(409, "EXPENSE_LOCKED", "Approved or rejected expenses cannot be changed. Submit a new expense if needed.");
  if (existing.version !== input.expectedVersion) throw new HttpError(409, "VERSION_CONFLICT", "This expense changed. Reload it before editing.");
  const category = await prisma.expenseCategory.findFirst({ where: { id: input.categoryId, organizationId, isActive: true }, select: { id: true } });
  if (!category) throw new HttpError(400, "INVALID_CATEGORY", "Choose an active category in your organization.");
  const nextRevision = existing.editRevision + 1;
  const updated = await prisma.$transaction(async (tx) => {
    const changed = await tx.expense.updateMany({
      where: { id: existing.id, organizationId, submitterId: userId, version: input.expectedVersion, status: { in: ["PENDING_APPROVAL", "EDITED"] } },
      data: { categoryId: input.categoryId, merchant: input.merchant, description: input.description, amount: input.amount, currency: input.currency, expenseDate: input.expenseDate, status: "EDITED", version: { increment: 1 }, editRevision: nextRevision, lastEditedAt: new Date() },
    });
    if (!changed.count) throw new HttpError(409, "VERSION_CONFLICT", "This expense changed. Reload it before editing.");
    const after = { categoryId: input.categoryId, merchant: input.merchant, description: input.description, amount: String(input.amount), currency: input.currency, expenseDate: input.expenseDate.toISOString() };
    await tx.expenseEditHistory.create({ data: { organizationId, expenseId: existing.id, editorId: userId, revision: nextRevision, before: { categoryId: existing.categoryId, merchant: existing.merchant, description: existing.description, amount: existing.amount.toString(), currency: existing.currency, expenseDate: existing.expenseDate.toISOString() }, after } });
    const notification = await tx.notification.create({ data: { organizationId, recipientId: existing.approverId, type: "EXPENSE_EDITED", title: "Expense updated", body: `${input.merchant} was updated and needs review.`, resourceType: "Expense", resourceId: existing.id } });
    await tx.auditLog.create({ data: { organizationId, actorId: userId, action: "EXPENSE_EDITED", entityType: "Expense", entityId: existing.id, metadata: { revision: nextRevision } } });
    return { expense: await tx.expense.findFirstOrThrow({ where: { id: existing.id, organizationId }, include: expenseIncludes }), notification };
  });
  publishNotification(updated.notification);
  response.json({ expense: updated.expense });
});

router.post("/:id/review", requireCsrf, async (request, response) => {
  const input = reviewSchema.parse(request.body);
  const { userId, organizationId, role } = request.auth!;
  if (role === "EMPLOYEE") throw new HttpError(403, "FORBIDDEN", "Only assigned managers and organization Admins may review expenses.");
  const prisma = getPrismaClient();
  const expenseId = z.string().uuid().parse(request.params.id);
  const updated = await prisma.$transaction(async (tx) => {
    // Manager reassignment and review both lock the tenant row. This makes the
    // current manager check and decision atomic with respect to reassignment.
    await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId}::uuid FOR UPDATE`;
    const existing = await tx.expense.findFirst({ where: { id: expenseId, organizationId }, select: {
      id: true, submitterId: true, approverId: true, status: true, version: true, merchant: true,
      submitter: { select: { role: true, managerId: true } },
    } });
    if (!existing) throw new HttpError(404, "NOT_FOUND", "The requested expense was not found.");
    if (existing.submitterId === userId) throw new HttpError(403, "SELF_APPROVAL", "You cannot review your own expense.");
    if (role === "MANAGER" && (existing.approverId !== userId || existing.submitter.role !== "EMPLOYEE" || existing.submitter.managerId !== userId)) {
      throw new HttpError(403, "NOT_ASSIGNED", "Only the employee's current assigned manager may review this expense.");
    }
    if (!["PENDING_APPROVAL", "EDITED"].includes(existing.status)) throw new HttpError(409, "ALREADY_DECIDED", "This expense already has a final decision.");
    if (existing.version !== input.expectedVersion) throw new HttpError(409, "VERSION_CONFLICT", "This expense changed. Reload it before reviewing.");
    const claimed = await tx.expense.updateMany({ where: { id: existing.id, organizationId, version: input.expectedVersion, status: { in: ["PENDING_APPROVAL", "EDITED"] }, ...(role === "ADMIN" ? {} : { approverId: userId }), submitterId: { not: userId } }, data: { status: input.decision, version: { increment: 1 }, updatedAt: new Date() } });
    if (!claimed.count) throw new HttpError(409, "ALREADY_DECIDED", "This expense changed or already has a final decision.");
    await tx.expenseReview.create({ data: { organizationId, expenseId: existing.id, reviewerId: userId, reviewerRole: role, expenseVersion: input.expectedVersion, decision: input.decision, remarks: input.remarks } });
    const notification = await tx.notification.create({ data: { organizationId, recipientId: existing.submitterId, type: input.decision === "APPROVED" ? "EXPENSE_APPROVED" : "EXPENSE_REJECTED", title: input.decision === "APPROVED" ? "Expense approved" : "Expense needs changes", body: `${existing.merchant} was ${input.decision.toLowerCase()}.${input.remarks ? ` ${input.remarks}` : ""}`, resourceType: "Expense", resourceId: existing.id } });
    await tx.auditLog.create({ data: { organizationId, actorId: userId, action: `EXPENSE_${input.decision}`, entityType: "Expense", entityId: existing.id, metadata: { version: input.expectedVersion } } });
    return { expense: await tx.expense.findFirstOrThrow({ where: { id: existing.id, organizationId }, include: expenseIncludes }), notification };
  });
  publishNotification(updated.notification);
  response.json({ expense: updated.expense });
});

router.get("/:id/duplicates", async (request, response) => {
  const { userId, organizationId, role } = request.auth!;
  const expenseId = z.string().uuid().parse(request.params.id);
  const source = await getPrismaClient().expense.findFirst({ where: { id: expenseId, organizationId, ...(role === "ADMIN" ? {} : { submitterId: userId }) }, select: { submitterId: true, categoryId: true, amount: true, expenseDate: true } });
  if (!source) throw new HttpError(404, "NOT_FOUND", "The requested expense was not found.");
  const matches = await getPrismaClient().expense.findMany({ where: { organizationId, submitterId: source.submitterId, categoryId: source.categoryId, amount: source.amount, expenseDate: source.expenseDate, id: { not: expenseId } }, select: { id: true, merchant: true, amount: true, currency: true, expenseDate: true, status: true }, take: 5 });
  response.json({ possibleDuplicates: matches });
});

export { router as expensesRouter };
