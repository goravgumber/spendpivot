import assert from "node:assert/strict";
import test from "node:test";
import { getReceiptStorageConfig, isAllowedReceiptType, matchesReceiptSignature } from "./receipt-storage.js";

test("receipt policy allows only configured MIME types with matching file signatures", () => {
  assert.equal(isAllowedReceiptType("application/pdf"), true);
  assert.equal(isAllowedReceiptType("image/jpeg"), true);
  assert.equal(isAllowedReceiptType("image/png"), true);
  assert.equal(isAllowedReceiptType("image/webp"), true);
  assert.equal(isAllowedReceiptType("text/html"), false);
  assert.equal(matchesReceiptSignature("application/pdf", new TextEncoder().encode("%PDF-1.7")), true);
  assert.equal(matchesReceiptSignature("image/jpeg", new Uint8Array([0xff, 0xd8, 0xff, 0x00])), true);
  assert.equal(matchesReceiptSignature("image/png", new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])), true);
  assert.equal(matchesReceiptSignature("image/webp", new TextEncoder().encode("RIFFabcdWEBP")), true);
  assert.equal(matchesReceiptSignature("image/png", new TextEncoder().encode("not an image")), false);
  assert.equal(matchesReceiptSignature("text/html", new TextEncoder().encode("<script>")), false);
});

test("receipt storage config rejects a dashboard URL with an actionable error", () => {
  assert.throws(
    () => getReceiptStorageConfig({ SUPABASE_URL: "https://supabase.com/dashboard/project/example", SUPABASE_SERVICE_ROLE_KEY: "server-only" }),
    { code: "RECEIPT_STORAGE_UNAVAILABLE", message: /project API URL, not a dashboard URL/ },
  );
});

test("receipt storage config normalizes the API origin and defaults the private bucket name", () => {
  assert.deepEqual(getReceiptStorageConfig({ SUPABASE_URL: "https://example.supabase.co/", SUPABASE_SERVICE_ROLE_KEY: "server-only" }), {
    base: "https://example.supabase.co",
    key: "server-only",
    bucket: "expense-receipts",
  });
});

test("receipt storage config requires HTTPS in production", () => {
  assert.throws(
    () => getReceiptStorageConfig({ SUPABASE_URL: "http://localhost:54321", SUPABASE_SERVICE_ROLE_KEY: "server-only", NODE_ENV: "production" }),
    { code: "RECEIPT_STORAGE_UNAVAILABLE", message: /requires an HTTPS Supabase project URL/ },
  );
});
