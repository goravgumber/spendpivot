import { HttpError } from "../errors/http-error.js";

const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
type ReceiptStorageEnvironment = Pick<NodeJS.ProcessEnv, "SUPABASE_URL" | "SUPABASE_SERVICE_ROLE_KEY" | "SUPABASE_RECEIPTS_BUCKET" | "NODE_ENV">;
export function getReceiptStorageConfig(environment: ReceiptStorageEnvironment = process.env) {
  const base = environment.SUPABASE_URL;
  const key = environment.SUPABASE_SERVICE_ROLE_KEY;
  const bucket = environment.SUPABASE_RECEIPTS_BUCKET ?? "expense-receipts";
  if (!base || !key) throw new HttpError(503, "RECEIPT_STORAGE_UNAVAILABLE", "Receipt storage is not configured.");
  let projectUrl: URL;
  try {
    projectUrl = new URL(base);
  } catch {
    throw new HttpError(503, "RECEIPT_STORAGE_UNAVAILABLE", "Set SUPABASE_URL to the Supabase project API URL.");
  }
  if (!/^https?:$/.test(projectUrl.protocol) || projectUrl.pathname !== "/" || projectUrl.search || projectUrl.hash || ["supabase.com", "www.supabase.com"].includes(projectUrl.hostname)) {
    throw new HttpError(503, "RECEIPT_STORAGE_UNAVAILABLE", "Set SUPABASE_URL to the Supabase project API URL, not a dashboard URL.");
  }
  if (environment.NODE_ENV === "production" && projectUrl.protocol !== "https:") {
    throw new HttpError(503, "RECEIPT_STORAGE_UNAVAILABLE", "Receipt storage requires an HTTPS Supabase project URL in production.");
  }
  return { base: projectUrl.origin, key, bucket };
}
function objectUrl(base: string, bucket: string, storageKey: string) {
  return `${base}/storage/v1/object/${encodeURIComponent(bucket)}/${storageKey.split("/").map(encodeURIComponent).join("/")}`;
}
export function isAllowedReceiptType(type: string) { return allowedTypes.has(type); }
export function matchesReceiptSignature(type: string, bytes: Uint8Array): boolean {
  if (type === "application/pdf") return bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  if (type === "image/jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === "image/png") return bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, index) => bytes[index] === value);
  if (type === "image/webp") return bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" && String.fromCharCode(...bytes.slice(8, 12)) === "WEBP";
  return false;
}

export async function uploadReceipt(storageKey: string, file: Express.Multer.File) {
  const { base, key, bucket } = getReceiptStorageConfig();
  const result = await fetch(objectUrl(base, bucket, storageKey), { method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": file.mimetype, "x-upsert": "false" }, body: new Uint8Array(file.buffer) });
  if (!result.ok) {
    const detail = await result.text().catch(() => "");
    console.error("Receipt upload failed", result.status, detail.slice(0, 200));
    throw new HttpError(502, "RECEIPT_UPLOAD_FAILED", "The receipt could not be uploaded.");
  }
}
export async function deleteReceipt(storageKey: string) {
  const { base, key, bucket } = getReceiptStorageConfig();
  await fetch(`${base}/storage/v1/object/${encodeURIComponent(bucket)}`, { method: "DELETE", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ prefixes: [storageKey] }) });
}
export async function createReceiptDownloadUrl(storageKey: string) {
  const { base, key, bucket } = getReceiptStorageConfig();
  const result = await fetch(`${base}/storage/v1/object/sign/${encodeURIComponent(bucket)}/${storageKey.split("/").map(encodeURIComponent).join("/")}`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ expiresIn: 300 }) });
  if (!result.ok) throw new HttpError(502, "RECEIPT_DOWNLOAD_FAILED", "A secure receipt link could not be created.");
  const payload = await result.json() as { signedURL?: string };
  if (!payload.signedURL) throw new HttpError(502, "RECEIPT_DOWNLOAD_FAILED", "A secure receipt link could not be created.");
  return payload.signedURL.startsWith("http") ? payload.signedURL : `${base}/storage/v1${payload.signedURL}`;
}
