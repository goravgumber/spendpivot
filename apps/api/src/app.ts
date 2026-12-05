import "dotenv/config";
import express from "express";
import helmet from "helmet";
import { getPrismaClient } from "../../../src/db/client.js";

export const app = express();

app.disable("x-powered-by");
app.use(helmet());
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
