import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../errors/http-error.js";

export function requireRoles(...roles: Array<"ADMIN" | "MANAGER" | "EMPLOYEE">) {
  return (request: Request, _response: Response, next: NextFunction) => {
    if (!request.auth || !roles.includes(request.auth.role)) {
      next(new HttpError(403, "FORBIDDEN", "You do not have access to this action."));
      return;
    }
    next();
  };
}
