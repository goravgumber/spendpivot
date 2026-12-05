import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL must be set before creating the database client.");
}

const globalForPrisma = globalThis as unknown as {
  spendPivotPrisma?: PrismaClient;
};

export const prisma =
  globalForPrisma.spendPivotPrisma ??
  new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.spendPivotPrisma = prisma;
}
