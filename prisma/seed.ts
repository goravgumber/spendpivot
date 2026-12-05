import "dotenv/config";
import argon2 from "argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed the database.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The demo seed is disabled in production.");
  }
  const demoPassword = process.env.DEMO_PASSWORD;
  if (!demoPassword || demoPassword.length < 12) {
    throw new Error("Set DEMO_PASSWORD to a password with at least 12 characters before seeding.");
  }
  const passwordHash = await argon2.hash(demoPassword, {
    type: argon2.argon2id,
    memoryCost: 65_536,
    timeCost: 3,
    parallelism: 1,
  });

  const organization = await prisma.organization.upsert({
    where: { slug: "spendpivot-demo" },
    update: {},
    create: {
      name: "SpendPivot Demo Company",
      slug: "spendpivot-demo",
      timeZone: "Asia/Kolkata",
    },
  });

  await prisma.user.upsert({
    where: { email: "admin@spendpivot.demo" },
    update: { displayName: "Demo Admin", role: "ADMIN", status: "ACTIVE", passwordHash, mustChangePassword: false },
    create: {
      organizationId: organization.id,
      email: "admin@spendpivot.demo",
      displayName: "Demo Admin",
      role: "ADMIN",
      status: "ACTIVE",
      passwordHash,
    },
  });
  const manager = await prisma.user.upsert({
    where: { email: "manager@spendpivot.demo" },
    update: { displayName: "Demo Manager", role: "MANAGER", status: "ACTIVE", managerId: null, passwordHash, mustChangePassword: false },
    create: {
      organizationId: organization.id,
      email: "manager@spendpivot.demo",
      displayName: "Demo Manager",
      role: "MANAGER",
      status: "ACTIVE",
      passwordHash,
    },
  });
  await prisma.user.upsert({
    where: { email: "employee@spendpivot.demo" },
    update: { displayName: "Demo Employee", role: "EMPLOYEE", status: "ACTIVE", managerId: manager.id, passwordHash, mustChangePassword: false },
    create: {
      organizationId: organization.id,
      email: "employee@spendpivot.demo",
      displayName: "Demo Employee",
      role: "EMPLOYEE",
      status: "ACTIVE",
      managerId: manager.id,
      passwordHash,
    },
  });

  await prisma.expenseCategory.createMany({
    data: [
      { organizationId: organization.id, name: "Travel", slug: "travel" },
      { organizationId: organization.id, name: "Meals", slug: "meals" },
      { organizationId: organization.id, name: "Office supplies", slug: "office-supplies" },
    ],
    skipDuplicates: true,
  });

  console.info(`Seeded organization ${organization.slug} (${organization.id}) with Admin, Manager, and Employee accounts.`);
  console.info(`Demo sign-in password is supplied through DEMO_PASSWORD; no password is printed or committed.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
