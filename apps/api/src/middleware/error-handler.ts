import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { Prisma } from "../../../../src/generated/prisma/client.js";
import { HttpError } from "../errors/http-error.js";
import multer from "multer";

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof HttpError) {
    response.status(error.status).json({ error: { code: error.code, message: error.message } });
    return;
  }
  if (error instanceof ZodError) {
    response.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Check the highlighted fields and try again.",
        fields: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
      },
    });
    return;
  }
  if (error instanceof multer.MulterError) {
    response.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: { code: error.code, message: error.code === "LIMIT_FILE_SIZE" ? "Receipts must be 10 MB or smaller." : "The uploaded receipt could not be processed." } });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
    response.status(409).json({ error: { code: "ALREADY_EXISTS", message: "That account or workspace is already in use." } });
    return;
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
    response.status(404).json({ error: { code: "NOT_FOUND", message: "The requested record was not found." } });
    return;
  }
  console.error("Unhandled API error", error);
  response.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Something went wrong. Please try again." } });
};
