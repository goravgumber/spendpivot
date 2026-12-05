export function getAllowedFrontendOrigins(env: NodeJS.ProcessEnv = process.env): string[] {
  const raw = env.FRONTEND_ORIGINS ?? (env.NODE_ENV === "production" ? "" : "http://localhost:5173,http://127.0.0.1:5173");
  if (!raw.trim()) throw new Error("FRONTEND_ORIGINS must be configured in production.");
  const origins = raw.split(",").map((value) => value.trim()).filter(Boolean);
  for (const origin of origins) {
    let parsed: URL;
    try { parsed = new URL(origin); } catch { throw new Error("FRONTEND_ORIGINS must contain valid origins."); }
    if (parsed.origin !== origin || !["http:", "https:"].includes(parsed.protocol)) throw new Error("FRONTEND_ORIGINS must contain only exact HTTP(S) origins.");
  }
  return [...new Set(origins)];
}
