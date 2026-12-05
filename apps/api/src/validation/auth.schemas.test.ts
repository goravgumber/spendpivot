import assert from "node:assert/strict";
import test from "node:test";
import { loginSchema, registerSchema } from "./auth.schemas.js";

test("login normalizes email case and whitespace", () => {
  const result = loginSchema.parse({ email: "  Alex@Example.COM  ", password: "correct horse battery staple" });
  assert.equal(result.email, "alex@example.com");
});

test("workspace registration requires a valid slug and strong password length", () => {
  const valid = registerSchema.safeParse({
    organizationName: "Northwind Services",
    organizationSlug: "northwind-services",
    adminName: "Alex Admin",
    email: "alex@example.com",
    password: "correct horse battery staple",
  });
  assert.equal(valid.success, true);

  const invalid = registerSchema.safeParse({
    organizationName: "Northwind",
    organizationSlug: "Northwind / Admin",
    adminName: "Alex Admin",
    email: "alex@example.com",
    password: "short",
  });
  assert.equal(invalid.success, false);
});
