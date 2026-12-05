import { Router } from "express";
import { z } from "zod";
import { getPrismaClient } from "../../../../src/db/client.js";
import { authenticate } from "../middleware/authenticate.js";
import { requirePasswordChangeComplete } from "../middleware/require-password-change-complete.js";
import { requireRoles } from "../middleware/authorization.js";

const router = Router();
router.use(authenticate, requirePasswordChangeComplete, requireRoles("ADMIN"));
router.get("/", async (request, response) => {
  const filter = z.object({ action: z.string().trim().max(100).optional(), entityType: z.string().trim().max(80).optional(), entityId: z.string().uuid().optional(), actorId: z.string().uuid().optional(), page: z.coerce.number().int().positive().default(1), pageSize: z.coerce.number().int().positive().max(100).default(50) }).parse(request.query);
  const where = { organizationId: request.auth!.organizationId, ...(filter.action ? { action: filter.action } : {}), ...(filter.entityType ? { entityType: filter.entityType } : {}), ...(filter.entityId ? { entityId: filter.entityId } : {}), ...(filter.actorId ? { actorId: filter.actorId } : {}) };
  const [entries, total] = await Promise.all([
    getPrismaClient().auditLog.findMany({ where, include: { actor: { select: { id: true, displayName: true, email: true } } }, orderBy: { createdAt: "desc" }, skip: (filter.page - 1) * filter.pageSize, take: filter.pageSize }),
    getPrismaClient().auditLog.count({ where }),
  ]);
  response.json({ entries, pagination: { page: filter.page, pageSize: filter.pageSize, total, pageCount: Math.ceil(total / filter.pageSize) } });
});
export { router as auditRouter };
