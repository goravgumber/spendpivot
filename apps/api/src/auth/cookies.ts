import type { Response } from "express";
import type { TokenPair } from "./token-service.js";

const secure = process.env.NODE_ENV === "production";
const sameSite = "lax" as const;

export function setSessionCookies(response: Response, pair: TokenPair, csrfToken: string): void {
  response.cookie("sp_access", pair.accessToken, {
    httpOnly: true,
    secure,
    sameSite,
    path: "/",
    maxAge: pair.accessMaxAge,
  });
  response.cookie("sp_refresh", pair.refreshToken, {
    httpOnly: true,
    secure,
    sameSite,
    path: "/api/v1/auth",
    maxAge: pair.refreshMaxAge,
  });
  // The browser client reads this token from pages such as /users. A cookie
  // scoped to /api/v1 is sent to the API but is invisible to document.cookie
  // on those pages, causing every protected write to fail CSRF validation.
  // Also expire the earlier API-scoped cookie so duplicate same-name cookies
  // cannot shadow the new root-scoped token after users sign in again.
  setCsrfCookie(response, csrfToken, pair.refreshMaxAge);
}

export function setCsrfCookie(response: Response, csrfToken: string, maxAge: number): void {
  response.clearCookie("sp_csrf", { httpOnly: false, secure, sameSite, path: "/api/v1" });
  response.cookie("sp_csrf", csrfToken, {
    httpOnly: false,
    secure,
    sameSite,
    path: "/",
    maxAge,
  });
}

export function clearSessionCookies(response: Response): void {
  response.clearCookie("sp_access", { httpOnly: true, secure, sameSite, path: "/" });
  response.clearCookie("sp_refresh", { httpOnly: true, secure, sameSite, path: "/api/v1/auth" });
  response.clearCookie("sp_csrf", { httpOnly: false, secure, sameSite, path: "/" });
  response.clearCookie("sp_csrf", { httpOnly: false, secure, sameSite, path: "/api/v1" });
}
