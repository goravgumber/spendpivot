import "dotenv/config";
import { randomBytes } from "node:crypto";
import argon2 from "argon2";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;
const organizationSlug = process.env.SPENDPIVOT_DEMO_ORG_SLUG;
const confirmation = process.env.SPENDPIVOT_DEMO_CONFIRM;
if (!connectionString) throw new Error("DATABASE_URL is required.");
if (process.env.NODE_ENV === "production") throw new Error("Workspace demo seeding is disabled in production.");
if (!organizationSlug || confirmation !== organizationSlug) {
  throw new Error("Set SPENDPIVOT_DEMO_ORG_SLUG and SPENDPIVOT_DEMO_CONFIRM to the exact same workspace slug.");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const demoPassword = randomBytes(18).toString("base64url");
const emails = {
  manager: `demo.manager.${organizationSlug}@spendpivot.test`,
  employeeOne: `demo.employee1.${organizationSlug}@spendpivot.test`,
  employeeTwo: `demo.employee2.${organizationSlug}@spendpivot.test`,
};
const marker = "[SpendPivot demo v1]";

async function main() {
  try {
    const organization = await prisma.organization.findUnique({ where: { slug: organizationSlug }, select: { id: true, name: true } });
    if (!organization) throw new Error(`Workspace '${organizationSlug}' was not found; no records were created.`);
    const admin = await prisma.user.findFirst({ where: { organizationId: organization.id, role: "ADMIN", status: "ACTIVE" }, select: { id: true } });
    if (!admin) throw new Error("An active Admin is required in the target workspace.");
    const existingDemoUsers = await prisma.user.findMany({ where: { email: { in: Object.values(emails) } }, select: { email: true } });
    if (existingDemoUsers.length) throw new Error("Demo accounts already exist; refusing to reset credentials or duplicate demo records.");
    const existingDemoExpenses = await prisma.expense.count({ where: { organizationId: organization.id, description: { startsWith: marker } } });
    if (existingDemoExpenses) throw new Error("Demo expenses already exist; refusing to duplicate records.");
    const categories = await prisma.expenseCategory.findMany({ where: { organizationId: organization.id, isActive: true }, orderBy: { name: "asc" }, take: 3, select: { id: true, name: true } });
    if (categories.length < 2) throw new Error("At least two active expense categories are required in the target workspace.");

    const passwordHash = await argon2.hash(demoPassword, { type: argon2.argon2id, memoryCost: 65_536, timeCost: 3, parallelism: 1 });
    await prisma.$transaction(async (tx) => {
      const createdManager = await tx.user.create({ data: { organizationId: organization.id, email: emails.manager, displayName: "Demo Manager", role: "MANAGER", status: "ACTIVE", passwordHash, mustChangePassword: false } });
      const employeeOne = await tx.user.create({ data: { organizationId: organization.id, email: emails.employeeOne, displayName: "Demo Employee One", role: "EMPLOYEE", status: "ACTIVE", managerId: createdManager.id, passwordHash, mustChangePassword: false } });
      const employeeTwo = await tx.user.create({ data: { organizationId: organization.id, email: emails.employeeTwo, displayName: "Demo Employee Two", role: "EMPLOYEE", status: "ACTIVE", managerId: createdManager.id, passwordHash, mustChangePassword: false } });
      await tx.auditLog.createMany({ data: [
        { organizationId: organization.id, actorId: admin.id, action: "USER_CREATED", entityType: "User", entityId: createdManager.id, metadata: { demo: true, role: "MANAGER" } },
        { organizationId: organization.id, actorId: admin.id, action: "USER_CREATED", entityType: "User", entityId: employeeOne.id, metadata: { demo: true, role: "EMPLOYEE" } },
        { organizationId: organization.id, actorId: admin.id, action: "USER_CREATED", entityType: "User", entityId: employeeTwo.id, metadata: { demo: true, role: "EMPLOYEE" } },
        { organizationId: organization.id, actorId: admin.id, action: "MANAGER_ASSIGNED", entityType: "User", entityId: employeeOne.id, metadata: { demo: true, managerId: createdManager.id } },
        { organizationId: organization.id, actorId: admin.id, action: "MANAGER_ASSIGNED", entityType: "User", entityId: employeeTwo.id, metadata: { demo: true, managerId: createdManager.id } },
      ] });

      const now = new Date();
      const expenseDate = (daysAgo: number) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysAgo));
      const submittedAt = (daysAgo: number) => new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
      const definitions = [
        { key: "employeeOne", submitterId: employeeOne.id, approverId: createdManager.id, categoryId: categories[0]!.id, merchant: "Metro Transit", description: `${marker} local client travel`, amount: "860.00", daysAgo: 0, status: "PENDING_APPROVAL" as const },
        { key: "employeeTwo", submitterId: employeeTwo.id, approverId: createdManager.id, categoryId: categories[1]!.id, merchant: "Cafe Juniper", description: `${marker} workshop refreshments`, amount: "2450.00", daysAgo: 1, status: "EDITED" as const },
        { key: "employeeOne", submitterId: employeeOne.id, approverId: createdManager.id, categoryId: categories[0]!.id, merchant: "SkyCab", description: `${marker} airport transfer`, amount: "1320.00", daysAgo: 3, status: "APPROVED" as const },
        { key: "employeeTwo", submitterId: employeeTwo.id, approverId: createdManager.id, categoryId: categories[1]!.id, merchant: "Saffron Table", description: `${marker} team dinner`, amount: "5400.00", daysAgo: 4, status: "REJECTED" as const },
        { key: "manager", submitterId: createdManager.id, approverId: admin.id, categoryId: categories[0]!.id, merchant: "RailConnect", description: `${marker} manager travel request`, amount: "2180.00", daysAgo: 0, status: "PENDING_APPROVAL" as const },
      ];

      for (const [index, definition] of definitions.entries()) {
        const when = submittedAt(definition.daysAgo);
        const decided = definition.status === "APPROVED" || definition.status === "REJECTED";
        const expense = await tx.expense.create({ data: {
          organizationId: organization.id,
          submitterId: definition.submitterId,
          approverId: definition.approverId,
          categoryId: definition.categoryId,
          merchant: definition.merchant,
          description: definition.description,
          amount: definition.amount,
          currency: "INR",
          expenseDate: expenseDate(definition.daysAgo),
          status: definition.status,
          version: definition.status === "PENDING_APPROVAL" ? 1 : 2,
          editRevision: definition.status === "EDITED" ? 1 : 0,
          submittedAt: when,
          lastEditedAt: definition.status === "EDITED" ? new Date(when.getTime() + 20 * 60 * 1000) : null,
        } });
        await tx.auditLog.create({ data: { organizationId: organization.id, actorId: definition.submitterId, action: "EXPENSE_SUBMITTED", entityType: "Expense", entityId: expense.id, metadata: { demo: true, sample: definition.key } } });

        if (definition.status === "EDITED") {
          await tx.expenseEditHistory.create({ data: { organizationId: organization.id, expenseId: expense.id, editorId: definition.submitterId, revision: 1, before: { merchant: definition.merchant, amount: "2250.00", description: "Workshop refreshments", categoryId: definition.categoryId }, after: { merchant: definition.merchant, amount: definition.amount, description: definition.description, categoryId: definition.categoryId } } });
          await tx.auditLog.create({ data: { organizationId: organization.id, actorId: definition.submitterId, action: "EXPENSE_EDITED", entityType: "Expense", entityId: expense.id, metadata: { demo: true, revision: 1 } } });
        }
        if (decided) {
          const decision = definition.status === "APPROVED" ? "APPROVED" : "REJECTED";
          const remarks = decision === "REJECTED" ? "Please add the attendee list and resubmit this expense." : "Receipt and business purpose reviewed.";
          await tx.expenseReview.create({ data: { organizationId: organization.id, expenseId: expense.id, reviewerId: createdManager.id, reviewerRole: "MANAGER", expenseVersion: 1, decision, remarks, createdAt: new Date(when.getTime() + 60 * 60 * 1000) } });
          await tx.auditLog.create({ data: { organizationId: organization.id, actorId: createdManager.id, action: `EXPENSE_${decision}`, entityType: "Expense", entityId: expense.id, metadata: { demo: true, version: 1 } } });
        }
        const recipientId = decided ? definition.submitterId : definition.approverId;
        const notificationType = definition.status === "APPROVED" ? "EXPENSE_APPROVED" : definition.status === "REJECTED" ? "EXPENSE_REJECTED" : "EXPENSE_SUBMITTED";
        await tx.notification.create({ data: { organizationId: organization.id, recipientId, type: notificationType, title: definition.status === "PENDING_APPROVAL" ? "Expense submitted" : definition.status === "EDITED" ? "Expense updated" : definition.status === "APPROVED" ? "Expense approved" : "Expense needs changes", body: `${definition.merchant}: ${definition.amount} INR (${definition.status.toLowerCase().replaceAll("_", " ")}).`, resourceType: "Expense", resourceId: expense.id, createdAt: new Date(when.getTime() + index * 1000) } });
      }
      await tx.notification.create({ data: { organizationId: organization.id, recipientId: employeeOne.id, type: "MANAGER_ASSIGNED", title: "Manager assigned", body: "A demo manager is assigned to this sample account." } });
      await tx.notification.create({ data: { organizationId: organization.id, recipientId: employeeTwo.id, type: "MANAGER_ASSIGNED", title: "Manager assigned", body: "A demo manager is assigned to this sample account." } });
      return createdManager;
    });

    console.info(JSON.stringify({
      organization: organization.name,
      users: [{ email: emails.manager, role: "MANAGER" }, { email: emails.employeeOne, role: "EMPLOYEE" }, { email: emails.employeeTwo, role: "EMPLOYEE" }],
      expenses: 5,
      password: demoPassword,
      note: "Demo accounts share this generated password. Change or deactivate them after review.",
    }));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Workspace demo seed failed.");
  process.exitCode = 1;
});
