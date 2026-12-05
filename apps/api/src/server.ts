import "dotenv/config";
import { z } from "zod";
import { app, allowedFrontendOrigins } from "./app.js";
import { createServer } from "node:http";
import { initializeRealtime } from "./services/realtime.js";

const environment = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
});

const { PORT } = environment.parse(process.env);

const server = createServer(app);
initializeRealtime(server, allowedFrontendOrigins);
server.listen(PORT, "0.0.0.0", () => {
  console.info(`SpendPivot API listening on port ${PORT}`);
});
