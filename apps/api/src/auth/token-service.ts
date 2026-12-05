import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { SignJWT, jwtVerify, type JWTPayload } from "jose";
import { HttpError } from "../errors/http-error.js";

const issuer = "spendpivot-api";
const audience = "spendpivot-web";
const accessLifetimeSeconds = 15 * 60;
export const refreshLifetimeMs = 7 * 24 * 60 * 60 * 1000;

export interface TokenClaims extends JWTPayload {
  sid: string;
  tokenUse: "access" | "refresh";
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  accessMaxAge: number;
  refreshMaxAge: number;
}

function signingKey(): Uint8Array {
  const value = process.env.JWT_SECRET;
  if (!value || Buffer.byteLength(value, "utf8") < 32) {
    throw new HttpError(503, "AUTH_NOT_CONFIGURED", "Authentication is not configured.");
  }
  return new TextEncoder().encode(value);
}

export function assertAuthConfigured(): void {
  signingKey();
}

export function hashSecret(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function newCsrfToken(): string {
  return randomBytes(32).toString("base64url");
}

export async function createTokenPair(userId: string, sessionId: string): Promise<TokenPair> {
  const key = signingKey();
  const now = Math.floor(Date.now() / 1000);
  const accessToken = await new SignJWT({ sid: sessionId, tokenUse: "access" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(userId)
    .setIssuedAt(now)
    .setExpirationTime(now + accessLifetimeSeconds)
    .sign(key);
  const refreshToken = await new SignJWT({ sid: sessionId, tokenUse: "refresh" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(issuer)
    .setAudience(audience)
    .setSubject(userId)
    .setIssuedAt(now)
    .setExpirationTime(now + Math.floor(refreshLifetimeMs / 1000))
    .setJti(randomBytes(32).toString("base64url"))
    .sign(key);

  return {
    accessToken,
    refreshToken,
    accessMaxAge: accessLifetimeSeconds * 1000,
    refreshMaxAge: refreshLifetimeMs,
  };
}

export async function verifyToken(token: string, tokenUse: TokenClaims["tokenUse"]): Promise<TokenClaims> {
  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(token, signingKey(), { issuer, audience, algorithms: ["HS256"] }));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(401, "UNAUTHENTICATED", "Your session is invalid or expired. Please sign in again.");
  }

  if (payload.tokenUse !== tokenUse || typeof payload.sid !== "string" || typeof payload.sub !== "string") {
    throw new HttpError(401, "UNAUTHENTICATED", "Your session is invalid or expired. Please sign in again.");
  }

  return payload as TokenClaims;
}

export function constantTimeMatch(left: string | undefined, right: string | undefined): boolean {
  if (!left || !right) return false;
  const a = Buffer.from(left, "utf8");
  const b = Buffer.from(right, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}
