import { Router } from "express";
import { getPrismaClient } from "../../../../src/db/client.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireCsrf } from "../middleware/csrf.js";
import { requireRoles } from "../middleware/authorization.js";
import { hashPassword } from "../services/auth.service.js";
import { HttpError } from "../errors/http-error.js";
import { z } from "zod";
import { toPublicUser } from "../services/auth.service.js";
import { publishNotification } from "../services/realtime.js";
import { requirePasswordChangeComplete } from "../middleware/require-password-change-complete.js";

const router = Router();
const createUserSchema = z.object({
  email: z.string().trim().email().max(320).transform((v) => v.toLowerCase()),
  displayName: z.string().trim().min(2).max(160),
  role: z.enum(["MANAGER", "EMPLOYEE"]),
  managerId: z.string().uuid().optional().nullable(),
  initialPassword: z.string().min(12).max(128),
}).superRefine((value, context) => {
  if (value.role === "EMPLOYEE" && !value.managerId) context.addIssue({ code: "custom", path: ["managerId"], message: "Choose an active manager for every employee." });
});

router.use(authenticate, requirePasswordChangeComplete);
router.get("/", requireRoles("ADMIN"), async (request, response) => {
  const organizationId = request.auth!.organizationId;
  const filter = z.object({ role: z.enum(["ADMIN", "MANAGER", "EMPLOYEE"]).optional(), status: z.enum(["INVITED", "ACTIVE", "DEACTIVATED"]).optional(), managerId: z.string().uuid().optional(), q: z.string().trim().max(160).optional(), page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().positive().max(100).default(50) }).parse(request.query);
  const where = { organizationId, ...(filter.role ? { role: filter.role } : {}), ...(filter.status ? { status: filter.status } : {}), ...(filter.managerId ? { managerId: filter.managerId } : {}), ...(filter.q ? { OR: [{ displayName: { contains: filter.q, mode: "insensitive" as const } }, { email: { contains: filter.q, mode: "insensitive" as const } }] } : {}) };
  const [users, total] = await Promise.all([getPrismaClient().user.findMany({
    where, orderBy: [{ status: "asc" }, { displayName: "asc" }], skip: (filter.page - 1) * filter.pageSize, take: filter.pageSize,
    include: { organization: true, manager: { select: { id: true, displayName: true, email: true } } },
  }), getPrismaClient().user.count({ where })]);
  response.json({ users: users.map((u) => ({ ...toPublicUser(u), status: u.status, manager: u.manager })), pagination: { page: filter.page, pageSize: filter.pageSize, total, pageCount: Math.ceil(total / filter.pageSize) } });
});

router.post("/", requireCsrf, requireRoles("ADMIN"), async (request, response) => {
  const input = createUserSchema.parse(request.body);
  const organizationId = request.auth!.organizationId;
  if (input.role === "MANAGER" && input.managerId) throw new HttpError(400, "INVALID_MANAGER", "Managers cannot be assigned to another manager.");
  const passwordHash = await hashPassword(input.initialPassword);
  const committed = await getPrismaClient().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId}::uuid FOR UPDATE`;
    if (input.managerId) {
      const manager = await tx.user.findFirst({ where: { id: input.managerId, organizationId, role: "MANAGER", status: "ACTIVE" }, select: { id: true } });
      if (!manager) throw new HttpError(400, "INVALID_MANAGER", "Choose an active manager in your organization.");
    }
    const created = await tx.user.create({ data: {
      organizationId, email: input.email, displayName: input.displayName, role: input.role,
      status: "ACTIVE", managerId: input.managerId ?? null, passwordHash, mustChangePassword: true,
    }, include: { organization: true } });
    await tx.auditLog.create({ data: { organizationId, actorId: request.auth!.userId, action: "USER_CREATED", entityType: "User", entityId: created.id, metadata: { role: input.role } } });
    const notification = input.role === "EMPLOYEE" && input.managerId ? await tx.notification.create({ data: { organizationId, recipientId: created.id, type: "MANAGER_ASSIGNED", title: "Manager assigned", body: "Your organization assigned you a manager for expense reviews." } }) : null;
    return { user: created, notification };
  });
  if (committed.notification) publishNotification(committed.notification);
  response.status(201).json({ user: toPublicUser(committed.user) });
});

router.patch("/:id/manager", requireCsrf, requireRoles("ADMIN"), async (request, response) => {
  const { managerId } = z.object({ managerId: z.string().uuid().nullable() }).parse(request.body);
  const organizationId = request.auth!.organizationId;
  const userId = z.string().uuid().parse(request.params.id);
  const updated = await getPrismaClient().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId}::uuid FOR UPDATE`;
    const employee = await tx.user.findFirst({ where: { id: userId, organizationId, role: "EMPLOYEE" }, select: { id: true, managerId: true } });
    if (!employee) throw new HttpError(404, "NOT_FOUND", "The requested user was not found.");
    if (managerId) {
      const manager = await tx.user.findFirst({ where: { id: managerId, organizationId, role: "MANAGER", status: "ACTIVE" }, select: { id: true } });
      if (!manager) throw new HttpError(400, "INVALID_MANAGER", "Choose an active manager in your organization.");
    }
    const result = await tx.user.update({ where: { id: employee.id }, data: { managerId } });
    await tx.auditLog.create({ data: { organizationId, actorId: request.auth!.userId, action: "MANAGER_ASSIGNED", entityType: "User", entityId: result.id, metadata: { previousManagerId: employee.managerId, managerId } } });
    const notification = managerId ? await tx.notification.create({ data: { organizationId, recipientId: result.id, type: "MANAGER_ASSIGNED", title: "Manager assigned", body: "Your organization assigned you a manager for expense reviews." } }) : null;
    return { result, notification };
  });
  if (updated.notification) publishNotification(updated.notification);
  response.json({ id: updated.result.id, managerId: updated.result.managerId });
});

router.patch("/:id/status", requireCsrf, requireRoles("ADMIN"), async (request, response) => {
  const { status } = z.object({ status: z.enum(["ACTIVE", "DEACTIVATED"]) }).parse(request.body);
  const organizationId = request.auth!.organizationId;
  const targetId = z.string().uuid().parse(request.params.id);
  if (targetId === request.auth!.userId && status === "DEACTIVATED") throw new HttpError(409, "CANNOT_DEACTIVATE_SELF", "Ask another organization Admin to deactivate your account.");
  await getPrismaClient().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId}::uuid FOR UPDATE`;
    const target = await tx.user.findFirst({ where: { id: targetId, organizationId }, select: { id: true, role: true, status: true } });
    if (!target) throw new HttpError(404, "NOT_FOUND", "The requested user was not found.");
    if (target.role === "ADMIN" && target.status === "ACTIVE" && status === "DEACTIVATED") {
      const otherAdmins = await tx.user.count({ where: { organizationId, role: "ADMIN", status: "ACTIVE", id: { not: target.id } } });
      if (!otherAdmins) throw new HttpError(409, "LAST_ADMIN", "An organization must have at least one active Admin.");
    }
    if (target.role === "MANAGER" && status === "DEACTIVATED") {
      const reports = await tx.user.count({ where: { organizationId, managerId: target.id } });
      if (reports) throw new HttpError(409, "MANAGER_HAS_REPORTS", "Reassign every employee previously assigned to this manager before deactivation.");
    }
    await tx.user.update({ where: { id: target.id }, data: { status, deactivatedAt: status === "DEACTIVATED" ? new Date() : null } });
    if (status === "DEACTIVATED") await tx.session.updateMany({ where: { organizationId, userId: target.id, revokedAt: null }, data: { revokedAt: new Date() } });
    await tx.auditLog.create({ data: { organizationId, actorId: request.auth!.userId, action: status === "ACTIVE" ? "USER_ACTIVATED" : "USER_DEACTIVATED", entityType: "User", entityId: target.id } });
  });
  response.status(204).end();
});

export { router as usersRouter };
