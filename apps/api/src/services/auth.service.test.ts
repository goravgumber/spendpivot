import assert from "node:assert/strict";
import test from "node:test";
import argon2 from "argon2";
import { hashPassword } from "./auth.service.js";

test("passwords are stored as Argon2id hashes and are not recoverable", async () => {
  const password = "correct horse battery staple";
  const digest = await hashPassword(password);
  assert.match(digest, /^\$argon2id\$/);
  assert.equal(digest.includes(password), false);
  assert.equal(await argon2.verify(digest, password), true);
  assert.equal(await argon2.verify(digest, "incorrect password"), false);
});
