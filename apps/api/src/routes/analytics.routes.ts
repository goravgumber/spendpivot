import { Router } from "express";
import { z } from "zod";
import { getPrismaClient } from "../../../../src/db/client.js";
import { HttpError } from "../errors/http-error.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireRoles } from "../middleware/authorization.js";
import { Prisma } from "../../../../src/generated/prisma/client.js";
import { requirePasswordChangeComplete } from "../middleware/require-password-change-complete.js";

const router = Router();
router.use(authenticate, requirePasswordChangeComplete, requireRoles("ADMIN"));
router.get("/summary", async (request, response) => {
  const range = z.object({
    from: z.coerce.date().optional(), to: z.coerce.date().optional(),
    status: z.enum(["PENDING_APPROVAL", "EDITED", "APPROVED", "REJECTED"]).optional(),
    categoryId: z.string().uuid().optional(), employeeId: z.string().uuid().optional(), approverId: z.string().uuid().optional(),
  }).parse(request.query);
  if (range.from && range.to && range.from > range.to) throw new HttpError(400, "INVALID_DATE_RANGE", "The start date must be before the end date.");
  const organizationId = request.auth!.organizationId;
  const organization = await getPrismaClient().organization.findUniqueOrThrow({ where: { id: organizationId }, select: { timeZone: true } });
  const todayLocalDate = calendarDateInZone(new Date(), organization.timeZone);
  const todayStart = zonedStartOfDate(todayLocalDate, organization.timeZone);
  const todayEnd = zonedStartOfDate(addCalendarDays(todayLocalDate, 1), organization.timeZone);
  const rangeStart = range.from ? zonedStartOfDate(calendarDateFromInput(range.from), organization.timeZone) : undefined;
  const rangeEnd = range.to ? zonedStartOfDate(addCalendarDays(calendarDateFromInput(range.to), 1), organization.timeZone) : undefined;
  const where = {
    organizationId,
    ...(rangeStart || rangeEnd ? { submittedAt: { ...(rangeStart ? { gte: rangeStart } : {}), ...(rangeEnd ? { lt: rangeEnd } : {}) } } : {}),
    ...(range.status ? { status: range.status } : {}), ...(range.categoryId ? { categoryId: range.categoryId } : {}),
    ...(range.employeeId ? { submitterId: range.employeeId } : {}), ...(range.approverId ? { approverId: range.approverId } : {}),
  };
  const prisma = getPrismaClient();
  const [groups, total, countToday, submittedToday, categoryGroups, monthlyTrend] = await Promise.all([
    prisma.expense.groupBy({ by: ["status"], where, _count: { _all: true }, _sum: { amount: true } }),
    prisma.expense.aggregate({ where, _sum: { amount: true }, _count: { _all: true } }),
    prisma.expense.count({ where: { organizationId, submittedAt: { gte: todayStart, lt: todayEnd } } }),
    prisma.expense.aggregate({ where: { organizationId, submittedAt: { gte: todayStart, lt: todayEnd } }, _sum: { amount: true }, _count: { _all: true } }),
    prisma.expense.groupBy({ by: ["categoryId"], where, _count: { _all: true }, _sum: { amount: true } }),
    prisma.$queryRaw<Array<{ month: string; amount: string; count: bigint }>>(Prisma.sql`
      SELECT to_char(date_trunc('month', "submittedAt" AT TIME ZONE ${organization.timeZone}), 'YYYY-MM') AS month,
             COALESCE(SUM("amount"), 0)::text AS amount, COUNT(*)::bigint AS count
      FROM "Expense"
      WHERE "organizationId" = ${organizationId}::uuid
        AND (${rangeStart ?? null}::timestamptz IS NULL OR "submittedAt" >= ${rangeStart ?? null}::timestamptz)
        AND (${rangeEnd ?? null}::timestamptz IS NULL OR "submittedAt" < ${rangeEnd ?? null}::timestamptz)
        AND (${range.status ?? null}::"ExpenseStatus" IS NULL OR "status" = ${range.status ?? null}::"ExpenseStatus")
        AND (${range.categoryId ?? null}::uuid IS NULL OR "categoryId" = ${range.categoryId ?? null}::uuid)
        AND (${range.employeeId ?? null}::uuid IS NULL OR "submitterId" = ${range.employeeId ?? null}::uuid)
        AND (${range.approverId ?? null}::uuid IS NULL OR "approverId" = ${range.approverId ?? null}::uuid)
      GROUP BY month
      ORDER BY month
    `),
  ]);
  const statusTotals = Object.fromEntries(["PENDING_APPROVAL", "EDITED", "APPROVED", "REJECTED"].map((status) => {
    const row = groups.find((g) => g.status === status);
    return [status, { count: row?._count._all ?? 0, amount: row?._sum.amount?.toString() ?? "0.00" }];
  }));
  const categories = await prisma.expenseCategory.findMany({ where: { organizationId, id: { in: categoryGroups.map((row) => row.categoryId) } }, select: { id: true, name: true } });
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  response.json({
    today: { count: countToday, amount: submittedToday._sum.amount?.toString() ?? "0.00" },
    submitted: { count: total._count._all, amount: total._sum.amount?.toString() ?? "0.00" },
    statusTotals,
    monthlyTrend: monthlyTrend.map((row) => ({ month: row.month, amount: row.amount, count: Number(row.count) })),
    categoryDistribution: categoryGroups.map((row) => ({ categoryId: row.categoryId, category: categoryNames.get(row.categoryId) ?? "Unknown", count: row._count._all, amount: row._sum.amount?.toString() ?? "0.00" })),
  });
});
interface CalendarDate { year: number; month: number; day: number }
function calendarDateFromInput(date: Date): CalendarDate {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}
function calendarDateInZone(date: Date, timeZone: string): CalendarDate {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((item) => item.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}
function addCalendarDays(date: CalendarDate, days: number): CalendarDate {
  const next = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return calendarDateFromInput(next);
}
function zonedStartOfDate(date: CalendarDate, timeZone: string): Date {
  const midnightUtc = Date.UTC(date.year, date.month - 1, date.day);
  let candidate = midnightUtc;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const localParts = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(candidate));
    const part = (type: Intl.DateTimeFormatPartTypes) => Number(localParts.find((item) => item.type === type)?.value);
    const localAsUtc = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
    candidate = midnightUtc - (localAsUtc - candidate);
  }
  return new Date(candidate);
}
export { router as analyticsRouter };
