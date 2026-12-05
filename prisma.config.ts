import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // Prisma CLI schema and migration operations use the direct/session URL.
  // The application Prisma client uses DATABASE_URL through its pg adapter.
  datasource: {
    // Empty is acceptable for schema-only CLI commands such as validate and
    // generate. Migration commands require DIRECT_URL to be configured.
    url: process.env.DIRECT_URL ?? "",
  },
});
