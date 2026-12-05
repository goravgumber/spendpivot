import { Router } from "express";
import rateLimit from "express-rate-limit";
import { getPrismaClient } from "../../../../src/db/client.js";
import { clearSessionCookies, setCsrfCookie, setSessionCookies } from "../auth/cookies.js";
import { createAuthSession, revokeSession, rotateAuthSession } from "../auth/session-service.js";
import { assertAuthConfigured, constantTimeMatch } from "../auth/token-service.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireCsrf } from "../middleware/csrf.js";
import { authenticateCredentials, registerOrganization, toPublicUser } from "../services/auth.service.js";
import { loginSchema, registerSchema } from "../validation/auth.schemas.js";
import { HttpError } from "../errors/http-error.js";
import argon2 from "argon2";
import { randomUUID } from "node:crypto";
import { hashPassword } from "../services/auth.service.js";
import { createTokenPair, hashSecret, newCsrfToken, refreshLifetimeMs } from "../auth/token-service.js";
import { z } from "zod";

const router = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many sign-in attempts. Try again in a few minutes." } },
});
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: { code: "RATE_LIMITED", message: "Too many workspace registrations. Try again later." } },
});
const passwordChangeSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(12).max(128) });

router.post("/register", registerLimiter, async (request, response) => {
  assertAuthConfigured();
  const input = registerSchema.parse(request.body);
  const { user, sessionUser } = await registerOrganization(input);
  const session = await createAuthSession(sessionUser);
  setSessionCookies(response, session.pair, session.csrfToken);
  response.status(201).json({ user, csrfToken: session.csrfToken });
});

router.post("/login", loginLimiter, async (request, response) => {
  assertAuthConfigured();
  const input = loginSchema.parse(request.body);
  const { user, publicUser } = await authenticateCredentials(input);
  const session = await createAuthSession(user);
  setSessionCookies(response, session.pair, session.csrfToken);
  response.status(200).json({ user: publicUser, csrfToken: session.csrfToken });
});

router.post("/refresh", async (request, response) => {
  assertAuthConfigured();
  const refreshToken = request.cookies?.sp_refresh as string | undefined;
  if (!refreshToken) throw new HttpError(401, "UNAUTHENTICATED", "Sign in to continue.");
  const cookieCsrf = request.cookies?.sp_csrf as string | undefined;
  const headerCsrf = request.get("x-csrf-token");
  if (!constantTimeMatch(cookieCsrf, headerCsrf)) {
    throw new HttpError(403, "CSRF_INVALID", "The request could not be verified. Refresh the page and try again.");
  }
  const session = await rotateAuthSession(refreshToken, cookieCsrf!);
  setSessionCookies(response, session.pair, session.csrfToken);
  response.status(200).json({ csrfToken: session.csrfToken });
});

router.post("/logout", authenticate, requireCsrf, async (request, response) => {
  const context = request.auth!;
  await revokeSession(context.sessionId, context.userId, context.organizationId);
  clearSessionCookies(response);
  response.status(204).end();
});

router.get("/me", authenticate, async (request, response) => {
  const context = request.auth!;
  const prismaUser = await getPrismaClient().user.findFirst({
    where: { id: context.userId, organizationId: context.organizationId },
    include: { organization: true },
  });
  if (!prismaUser) throw new HttpError(401, "UNAUTHENTICATED", "Sign in to continue.");
  response.status(200).json({ user: toPublicUser(prismaUser) });
});

router.get("/csrf", authenticate, (request, response) => {
  const token = request.cookies?.sp_csrf as string | undefined;
  if (!token || !constantTimeMatch(hashSecret(token), request.authSession!.csrfTokenHash)) {
    throw new HttpError(403, "CSRF_INVALID", "The request could not be verified. Refresh the page and try again.");
  }
  // Upgrade sessions created before the CSRF cookie was readable from app routes.
  setCsrfCookie(response, token, Math.max(0, request.authSession!.expiresAt.getTime() - Date.now()));
  response.status(204).end();
});

router.post("/password", authenticate, requireCsrf, async (request, response) => {
  const input = passwordChangeSchema.parse(request.body);
  if (input.currentPassword === input.newPassword) throw new HttpError(400, "PASSWORD_UNCHANGED", "Choose a password different from your current password.");
  const context = request.auth!;
  const prisma = getPrismaClient();
  const currentUser = await prisma.user.findFirst({ where: { id: context.userId, organizationId: context.organizationId }, include: { organization: true } });
  if (!currentUser?.passwordHash || !await argon2.verify(currentUser.passwordHash, input.currentPassword)) throw new HttpError(400, "INVALID_CURRENT_PASSWORD", "Your current password is incorrect.");
  const passwordHash = await hashPassword(input.newPassword);
  const sessionId = randomUUID();
  const pair = await createTokenPair(context.userId, sessionId);
  const csrfToken = newCsrfToken();
  const now = new Date();
  const updatedUser = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.update({ where: { id: context.userId }, data: { passwordHash, mustChangePassword: false }, include: { organization: true } });
    await tx.session.updateMany({ where: { organizationId: context.organizationId, userId: context.userId, revokedAt: null }, data: { revokedAt: now } });
    await tx.session.create({ data: { id: sessionId, organizationId: context.organizationId, userId: context.userId, refreshTokenHash: hashSecret(pair.refreshToken), csrfTokenHash: hashSecret(csrfToken), expiresAt: new Date(now.getTime() + refreshLifetimeMs), lastUsedAt: now } });
    await tx.auditLog.create({ data: { organizationId: context.organizationId, actorId: context.userId, action: "PASSWORD_CHANGED", entityType: "User", entityId: context.userId } });
    return updated;
  });
  setSessionCookies(response, pair, csrfToken);
  response.status(200).json({ user: toPublicUser(updatedUser), csrfToken });
});

export { router as authRouter };
