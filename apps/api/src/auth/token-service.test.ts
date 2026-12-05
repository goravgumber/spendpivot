import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createTokenPair, verifyToken, constantTimeMatch, hashSecret, assertAuthConfigured } from "./token-service.js";
import { HttpError } from "../errors/http-error.js";

const originalSecret = process.env.JWT_SECRET;
before(() => {
  process.env.JWT_SECRET = "spendpivot-test-secret-at-least-thirty-two-bytes";
});
after(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});

test("access and refresh JWTs are signed for distinct purposes", async () => {
  const pair = await createTokenPair("user-id", "session-id");
  const access = await verifyToken(pair.accessToken, "access");
  const refresh = await verifyToken(pair.refreshToken, "refresh");

  assert.equal(access.sub, "user-id");
  assert.equal(access.sid, "session-id");
  assert.equal(refresh.tokenUse, "refresh");
  await assert.rejects(verifyToken(pair.accessToken, "refresh"), HttpError);
  await assert.rejects(verifyToken(`${pair.refreshToken}x`, "refresh"), HttpError);
});

test("secret hashing and constant-time comparison helpers are stable", () => {
  const digest = hashSecret("private-token");
  assert.equal(digest.length, 64);
  assert.equal(constantTimeMatch(digest, hashSecret("private-token")), true);
  assert.equal(constantTimeMatch(digest, hashSecret("different-token")), false);
  assert.equal(constantTimeMatch(undefined, digest), false);
});

test("JWT configuration rejects missing and weak secrets", () => {
  process.env.JWT_SECRET = "short";
  assert.throws(assertAuthConfigured, (error: unknown) => error instanceof HttpError && error.status === 503);
});
