import "dotenv/config";
import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import cors from "cors";
import { getPrismaClient } from "../../../src/db/client.js";
import { authRouter } from "./routes/auth.routes.js";
import { errorHandler } from "./middleware/error-handler.js";
import { HttpError } from "./errors/http-error.js";
import { usersRouter } from "./routes/users.routes.js";
import { expensesRouter } from "./routes/expenses.routes.js";
import { notificationsRouter } from "./routes/notifications.routes.js";
import { analyticsRouter } from "./routes/analytics.routes.js";
import { attachmentsRouter } from "./routes/attachments.routes.js";
import { auditRouter } from "./routes/audit.routes.js";
import { getAllowedFrontendOrigins } from "./config/origins.js";
import path from "node:path";

export const app = express();

app.disable("x-powered-by");
app.set("json replacer", (_key: string, value: unknown) => typeof value === "bigint" ? value.toString() : value);
app.use(helmet());
export const allowedFrontendOrigins = getAllowedFrontendOrigins();
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedFrontendOrigins.includes(origin)) {
      callback(null, true);
      return;
    }
    callback(new HttpError(403, "ORIGIN_NOT_ALLOWED", "This origin is not allowed."));
  },
  credentials: true,
}));
app.use(cookieParser());
app.use(express.json({ limit: "1mb" }));

app.get("/api/v1/health/live", (_request, response) => {
  response.status(200).json({ status: "ok" });
});

app.get("/api/v1/health/ready", async (_request, response) => {
  try {
    await getPrismaClient().$queryRaw`SELECT 1`;
    response.status(200).json({ status: "ready" });
  } catch {
    response.status(503).json({ status: "unavailable" });
  }
});

app.use("/api/v1/auth", authRouter);
app.use("/api/v1/users", usersRouter);
app.use("/api/v1/expenses", expensesRouter);
app.use("/api/v1/notifications", notificationsRouter);
app.use("/api/v1/analytics", analyticsRouter);
app.use("/api/v1/attachments", attachmentsRouter);
app.use("/api/v1/audit", auditRouter);

if (process.env.NODE_ENV === "production") {
  const webAssets = path.resolve(process.cwd(), "apps/web/dist");
  app.use(express.static(webAssets, { index: false, maxAge: "1y", immutable: true }));
  app.get(/^(?!\/api\/|\/socket\.io\/).*/, (_request, response, next) => {
    response.sendFile(path.join(webAssets, "index.html"), (error) => { if (error) next(error); });
  });
}

app.use((_request, response) => {
  response.status(404).json({ error: { code: "NOT_FOUND", message: "The requested endpoint was not found." } });
});

app.use(errorHandler);
