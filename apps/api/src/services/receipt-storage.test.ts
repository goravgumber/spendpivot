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

test("receipt storage config rejects malformed and arbitrary external URLs", () => {
  assert.throws(
    () => getReceiptStorageConfig({ SUPABASE_URL: "not-a-url", SUPABASE_SERVICE_ROLE_KEY: "server-only" }),
    { code: "RECEIPT_STORAGE_UNAVAILABLE" },
  );
  assert.throws(
    () => getReceiptStorageConfig({ SUPABASE_URL: "https://attacker.example", SUPABASE_SERVICE_ROLE_KEY: "server-only" }),
    { code: "RECEIPT_STORAGE_UNAVAILABLE", message: /must use a Supabase project host/ },
  );
});

test("receipt storage config permits an explicitly listed custom project host", () => {
  assert.equal(getReceiptStorageConfig({
    SUPABASE_URL: "https://storage.example.com",
    SUPABASE_SERVICE_ROLE_KEY: "server-only",
    SUPABASE_STORAGE_ALLOWED_HOSTS: "storage.example.com,other.example.com",
  }).base, "https://storage.example.com");
});

test("receipt storage config requires exact custom-host allowlist matches", () => {
  assert.throws(
    () => getReceiptStorageConfig({
      SUPABASE_URL: "https://uploads.storage.example.com",
      SUPABASE_SERVICE_ROLE_KEY: "server-only",
      SUPABASE_STORAGE_ALLOWED_HOSTS: "storage.example.com",
    }),
    { code: "RECEIPT_STORAGE_UNAVAILABLE", message: /must use a Supabase project host/ },
  );
});

test("receipt storage config permits loopback HTTP for local development", () => {
  assert.equal(getReceiptStorageConfig({
    SUPABASE_URL: "http://127.0.0.1:54321",
    SUPABASE_SERVICE_ROLE_KEY: "server-only",
    NODE_ENV: "development",
  }).base, "http://127.0.0.1:54321");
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
    () => getReceiptStorageConfig({ SUPABASE_URL: "http://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "server-only", NODE_ENV: "production" }),
    { code: "RECEIPT_STORAGE_UNAVAILABLE", message: /requires an HTTPS Supabase project URL/ },
  );
});

test("receipt storage config rejects bucket values that could alter a URL path", () => {
  for (const bucket of ["..", "folder/receipt", "bad_bucket", "UpperCase"]) {
    assert.throws(
      () => getReceiptStorageConfig({ SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "server-only", SUPABASE_RECEIPTS_BUCKET: bucket }),
      { code: "RECEIPT_STORAGE_UNAVAILABLE", message: /lowercase bucket name/ },
    );
  }
});
