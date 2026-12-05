import assert from "node:assert/strict";
import { test } from "node:test";
import request from "supertest";
import { app } from "../app.js";

test("CORS accepts the configured local frontend origins with credentials and preflight", async () => {
  for (const origin of ["http://localhost:5173", "http://127.0.0.1:5173"]) {
    const response = await request(app).options("/api/v1/auth/register").set("Origin", origin).set("Access-Control-Request-Method", "POST").set("Access-Control-Request-Headers", "content-type,x-csrf-token");
    assert.equal(response.status, 204);
    assert.equal(response.headers["access-control-allow-origin"], origin);
    assert.equal(response.headers["access-control-allow-credentials"], "true");
  }
});

test("CORS rejects an unconfigured origin", async () => {
  const response = await request(app).options("/api/v1/auth/register").set("Origin", "https://attacker.example").set("Access-Control-Request-Method", "POST");
  assert.equal(response.status, 403);
  assert.equal(response.body.error.code, "ORIGIN_NOT_ALLOWED");
});
