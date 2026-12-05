export interface SessionUser {
  id: string; email: string; displayName: string; role: "ADMIN" | "MANAGER" | "EMPLOYEE";
  mustChangePassword: boolean; organization: { id: string; name: string; slug: string; timeZone: string };
}
let refreshInFlight: Promise<boolean> | null = null;
function csrfCookie() { return document.cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith("sp_csrf="))?.slice("sp_csrf=".length); }
async function readableCsrfCookie() {
  let token = csrfCookie();
  if (!token) {
    const response = await fetch("/api/v1/auth/csrf", { credentials: "include" });
    if (!response.ok) return undefined;
    token = csrfCookie();
  }
  return token ? decodeURIComponent(token) : undefined;
}
async function refreshSession() {
  if (!refreshInFlight) {
    refreshInFlight = readableCsrfCookie().then((csrf) => fetch("/api/v1/auth/refresh", { method: "POST", credentials: "include", headers: { "x-csrf-token": csrf ?? "" } }))
      .then((response) => response.ok).catch(() => false).finally(() => { refreshInFlight = null; });
  }
  return refreshInFlight;
}
export async function api<T>(path: string, init: RequestInit = {}, canRetry = true): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) headers.set("Content-Type", "application/json");
  const unsafe = !["GET", "HEAD", "OPTIONS"].includes(init.method ?? "GET");
  const needsCsrf = unsafe && !["/auth/login", "/auth/register"].includes(path);
  const csrf = needsCsrf ? await readableCsrfCookie() : csrfCookie() ? decodeURIComponent(csrfCookie()!) : undefined;
  if (csrf && unsafe) headers.set("x-csrf-token", csrf);
  const response = await fetch(`/api/v1${path}`, { ...init, headers, credentials: "include" });
  if (response.status === 401 && canRetry && !["/auth/login", "/auth/register", "/auth/refresh"].includes(path)) {
    if (await refreshSession()) return api<T>(path, init, false);
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error?.error?.message ?? "Something went wrong. Try again.");
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
