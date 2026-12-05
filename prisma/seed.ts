import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed the database.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  const organization = await prisma.organization.upsert({
    where: { slug: "spendpivot-demo" },
    update: {},
    create: {
      name: "SpendPivot Demo Company",
      slug: "spendpivot-demo",
      users: {
        create: {
          email: "admin@spendpivot.demo",
          displayName: "Demo Admin",
          role: "ADMIN",
          status: "ACTIVE",
        },
      },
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

  console.info(`Seeded organization ${organization.slug} (${organization.id}).`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
