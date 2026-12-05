import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { getPrismaClient } from "../../../../src/db/client.js";
import { verifyToken } from "../auth/token-service.js";

interface PersistedNotification { id: string; organizationId: string; recipientId: string; type: string; title: string; body: string; resourceType: string | null; resourceId: string | null; readAt: Date | null; createdAt: Date }
let io: Server | undefined;
function cookieFromHeader(header: string | undefined, name: string) {
  return header?.split(";").map((item) => item.trim()).find((item) => item.startsWith(`${name}=`))?.slice(name.length + 1);
}
export function initializeRealtime(server: HttpServer, allowedOrigins: string[]) {
  io = new Server(server, { cors: { origin: allowedOrigins, credentials: true }, transports: ["websocket", "polling"] });
  io.use(async (socket, next) => {
    try {
      const token = cookieFromHeader(socket.handshake.headers.cookie, "sp_access");
      if (!token) return next(new Error("Unauthorized"));
      const claims = await verifyToken(decodeURIComponent(token), "access");
      const session = await getPrismaClient().session.findUnique({ where: { id: claims.sid }, include: { user: { include: { organization: true } } } });
      if (!session || session.userId !== claims.sub || session.revokedAt || session.expiresAt <= new Date() || session.user.status !== "ACTIVE" || session.user.organization.status !== "ACTIVE") return next(new Error("Unauthorized"));
      socket.data.userId = session.userId;
      socket.data.organizationId = session.organizationId;
      socket.data.sessionId = session.id;
      next();
    } catch { next(new Error("Unauthorized")); }
  });
  io.on("connection", (socket) => {
    socket.join(`notifications:${String(socket.data.userId)}`);
    const validation = setInterval(async () => {
      try {
        const session = await getPrismaClient().session.findUnique({ where: { id: String(socket.data.sessionId) }, include: { user: { include: { organization: true } } } });
        if (!session || session.revokedAt || session.expiresAt <= new Date() || session.user.status !== "ACTIVE" || session.user.organization.status !== "ACTIVE") socket.disconnect(true);
      } catch { socket.disconnect(true); }
    }, 30_000);
    validation.unref();
    socket.on("disconnect", () => clearInterval(validation));
  });
  return io;
}
export function publishNotification(notification: PersistedNotification) {
  io?.to(`notifications:${notification.recipientId}`).emit("notification", notification);
}
