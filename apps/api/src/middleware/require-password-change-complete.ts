import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../errors/http-error.js";

export function requirePasswordChangeComplete(_request: Request, _response: Response, next: NextFunction) {
  if (_request.auth?.mustChangePassword) {
    next(new HttpError(403, "PASSWORD_CHANGE_REQUIRED", "Change your temporary password before continuing."));
    return;
  }
  next();
}
