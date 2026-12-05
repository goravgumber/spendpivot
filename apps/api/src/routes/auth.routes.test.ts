import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import request from "supertest";
import { app } from "../app.js";

const originalSecret = process.env.JWT_SECRET;
before(() => {
  delete process.env.JWT_SECRET;
});
after(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});

test("registration fails closed when authentication secrets are not configured", async () => {
  const response = await request(app).post("/api/v1/auth/register").send({
    organizationName: "Northwind Services",
    organizationSlug: "northwind-services",
    adminName: "Alex Admin",
    email: "alex@example.com",
    password: "correct horse battery staple",
  });
  assert.equal(response.status, 503);
  assert.equal(response.body.error.code, "AUTH_NOT_CONFIGURED");
  assert.equal(response.headers["set-cookie"], undefined);
});

test("login fails closed when authentication secrets are not configured", async () => {
  const response = await request(app).post("/api/v1/auth/login").send({ email: "alex@example.com", password: "anything" });
  assert.equal(response.status, 503);
  assert.equal(response.body.error.code, "AUTH_NOT_CONFIGURED");
});
