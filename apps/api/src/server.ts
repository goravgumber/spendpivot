import "dotenv/config";
import { z } from "zod";
import { app } from "./app.js";

const environment = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
});

const { PORT } = environment.parse(process.env);

app.listen(PORT, () => {
  console.info(`SpendPivot API listening on port ${PORT}`);
});
