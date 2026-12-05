import type { NextFunction, Request, Response } from "express";
import { constantTimeMatch, hashSecret } from "../auth/token-service.js";
import { HttpError } from "../errors/http-error.js";

export function requireCsrf(request: Request, _response: Response, next: NextFunction): void {
  const cookieToken = request.cookies?.sp_csrf as string | undefined;
  const headerToken = request.get("x-csrf-token");
  if (!request.authSession || !constantTimeMatch(cookieToken, headerToken) || !constantTimeMatch(hashSecret(cookieToken ?? ""), request.authSession.csrfTokenHash)) {
    next(new HttpError(403, "CSRF_INVALID", "The request could not be verified. Refresh the page and try again."));
    return;
  }
  next();
}
