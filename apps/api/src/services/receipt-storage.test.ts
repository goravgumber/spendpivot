import assert from "node:assert/strict";
import test from "node:test";
import { isAllowedReceiptType, matchesReceiptSignature } from "./receipt-storage.js";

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
