import type { NextFunction, Request, Response } from "express";
import { getPrismaClient } from "../../../../src/db/client.js";
import { HttpError } from "../errors/http-error.js";
import { verifyToken } from "../auth/token-service.js";

export async function authenticate(request: Request, _response: Response, next: NextFunction): Promise<void> {
  try {
    const token = request.cookies?.sp_access;
    if (!token) throw new HttpError(401, "UNAUTHENTICATED", "Sign in to continue.");

    const claims = await verifyToken(token, "access");
    const session = await getPrismaClient().session.findUnique({
      where: { id: claims.sid },
      include: { user: { include: { organization: true } } },
    });
    const now = new Date();

    if (
      !session || session.userId !== claims.sub || session.revokedAt || session.expiresAt <= now ||
      session.user.status !== "ACTIVE" || session.user.organization.status !== "ACTIVE"
    ) {
      throw new HttpError(401, "UNAUTHENTICATED", "Your session is invalid or expired. Please sign in again.");
    }

    request.auth = {
      userId: session.user.id,
      organizationId: session.user.organizationId,
      role: session.user.role,
      sessionId: session.id,
      mustChangePassword: session.user.mustChangePassword,
    };
    request.authSession = session;
    next();
  } catch (error) {
    next(error);
  }
}
