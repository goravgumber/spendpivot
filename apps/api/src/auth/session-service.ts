import { randomUUID } from "node:crypto";
import type { Session, User } from "../../../../src/generated/prisma/client.js";
import { getPrismaClient } from "../../../../src/db/client.js";
import { HttpError } from "../errors/http-error.js";
import { createTokenPair, hashSecret, newCsrfToken, refreshLifetimeMs, verifyToken, constantTimeMatch } from "./token-service.js";

export interface AuthSession {
  session: Session;
  pair: Awaited<ReturnType<typeof createTokenPair>>;
  csrfToken: string;
}

export async function createAuthSession(user: User): Promise<AuthSession> {
  const prisma = getPrismaClient();
  const sessionId = randomUUID();
  const pair = await createTokenPair(user.id, sessionId);
  const csrfToken = newCsrfToken();
  const now = new Date();
  const session = await prisma.session.create({
    data: {
      id: sessionId,
      organizationId: user.organizationId,
      userId: user.id,
      refreshTokenHash: hashSecret(pair.refreshToken),
      csrfTokenHash: hashSecret(csrfToken),
      expiresAt: new Date(now.getTime() + refreshLifetimeMs),
      lastUsedAt: now,
    },
  });
  return { session, pair, csrfToken };
}

export async function rotateAuthSession(refreshToken: string, csrfToken: string): Promise<AuthSession> {
  const prisma = getPrismaClient();
  const claims = await verifyToken(refreshToken, "refresh");
  const tokenHash = hashSecret(refreshToken);
  const session = await prisma.session.findUnique({
    where: { id: claims.sid },
    include: { user: { include: { organization: true } } },
  });
  const now = new Date();

  if (!session || session.userId !== claims.sub || session.revokedAt || session.expiresAt <= now || session.user.status !== "ACTIVE" || session.user.organization.status !== "ACTIVE") {
    throw new HttpError(401, "UNAUTHENTICATED", "Your session is invalid or expired. Please sign in again.");
  }
  if (!constantTimeMatch(tokenHash, session.refreshTokenHash)) {
    await prisma.session.updateMany({ where: { id: session.id, revokedAt: null }, data: { revokedAt: now } });
    throw new HttpError(401, "UNAUTHENTICATED", "Your session was reused. Please sign in again.");
  }
  if (!constantTimeMatch(hashSecret(csrfToken), session.csrfTokenHash)) {
    throw new HttpError(403, "CSRF_INVALID", "The request could not be verified. Refresh the page and try again.");
  }

  const pair = await createTokenPair(session.userId, session.id);
  const nextCsrfToken = newCsrfToken();
  const expiresAt = new Date(now.getTime() + refreshLifetimeMs);
  const rotated = await prisma.session.updateMany({
    where: {
      id: session.id,
      refreshTokenHash: tokenHash,
      csrfTokenHash: session.csrfTokenHash,
      revokedAt: null,
      expiresAt: { gt: now },
    },
    data: {
      refreshTokenHash: hashSecret(pair.refreshToken),
      csrfTokenHash: hashSecret(nextCsrfToken),
      expiresAt,
      lastUsedAt: now,
    },
  });
  if (rotated.count !== 1) {
    throw new HttpError(409, "SESSION_CHANGED", "Your session changed. Please sign in again.");
  }

  const updated = await prisma.session.findUniqueOrThrow({ where: { id: session.id } });
  return { session: updated, pair, csrfToken: nextCsrfToken };
}

export async function revokeSession(sessionId: string, userId: string, organizationId: string): Promise<void> {
  await getPrismaClient().session.updateMany({
    where: { id: sessionId, userId, organizationId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
