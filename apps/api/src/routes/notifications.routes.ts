import { Router } from "express";
import { z } from "zod";
import { getPrismaClient } from "../../../../src/db/client.js";
import { HttpError } from "../errors/http-error.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireCsrf } from "../middleware/csrf.js";
import { requirePasswordChangeComplete } from "../middleware/require-password-change-complete.js";

const router = Router();
router.use(authenticate, requirePasswordChangeComplete);
router.get("/unread-count", async (request, response) => {
  const count = await getPrismaClient().notification.count({ where: { organizationId: request.auth!.organizationId, recipientId: request.auth!.userId, readAt: null } });
  response.json({ count });
});
router.get("/", async (request, response) => {
  const { userId, organizationId } = request.auth!;
  const cursor = request.query.cursor ? z.string().uuid().parse(request.query.cursor) : undefined;
  const notifications = await getPrismaClient().notification.findMany({ where: { organizationId, recipientId: userId }, orderBy: { createdAt: "desc" }, take: 50, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
  response.json({ notifications });
});
router.post("/:id/read", requireCsrf, async (request, response) => {
  const { userId, organizationId } = request.auth!;
  const id = z.string().uuid().parse(request.params.id);
  const result = await getPrismaClient().notification.updateMany({ where: { id, organizationId, recipientId: userId, readAt: null }, data: { readAt: new Date() } });
  if (!result.count) {
    const exists = await getPrismaClient().notification.findFirst({ where: { id, organizationId, recipientId: userId }, select: { id: true } });
    if (!exists) throw new HttpError(404, "NOT_FOUND", "The requested notification was not found.");
  }
  response.status(204).end();
});
router.post("/read-all", requireCsrf, async (request, response) => {
  await getPrismaClient().notification.updateMany({ where: { organizationId: request.auth!.organizationId, recipientId: request.auth!.userId, readAt: null }, data: { readAt: new Date() } });
  response.status(204).end();
});
export { router as notificationsRouter };
