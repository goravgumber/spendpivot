import argon2, { type HashOptions } from "argon2";
import { getPrismaClient } from "../../../../src/db/client.js";
import type { LoginInput, RegisterInput } from "../validation/auth.schemas.js";
import { HttpError } from "../errors/http-error.js";

const passwordOptions: HashOptions = {
  type: argon2.argon2id,
  memoryCost: 65_536,
  timeCost: 3,
  parallelism: 1,
};

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, passwordOptions);
}

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  role: "ADMIN" | "MANAGER" | "EMPLOYEE";
  mustChangePassword: boolean;
  organization: { id: string; name: string; slug: string; timeZone: string };
}

export function toPublicUser(user: {
  id: string;
  email: string;
  displayName: string;
  role: "ADMIN" | "MANAGER" | "EMPLOYEE";
  mustChangePassword: boolean;
  organizationId: string;
  organization: { id: string; name: string; slug: string; timeZone: string };
}): PublicUser {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
    organization: {
      id: user.organization.id,
      name: user.organization.name,
      slug: user.organization.slug,
      timeZone: user.organization.timeZone,
    },
  };
}

export async function registerOrganization(input: RegisterInput) {
  const prisma = getPrismaClient();
  const passwordHash = await hashPassword(input.password);
  const created = await prisma.$transaction(async (tx) => {
    const organization = await tx.organization.create({
      data: {
        name: input.organizationName,
        slug: input.organizationSlug,
        timeZone: "Asia/Kolkata",
        categories: {
          create: [
            { name: "Travel", slug: "travel" },
            { name: "Meals", slug: "meals" },
            { name: "Office supplies", slug: "office-supplies" },
          ],
        },
      },
    });
    const user = await tx.user.create({
      data: {
        organizationId: organization.id,
        email: input.email,
        displayName: input.adminName,
        role: "ADMIN",
        status: "ACTIVE",
        passwordHash,
      },
      include: { organization: true },
    });
    return { organization, user };
  });

  return { user: toPublicUser(created.user), sessionUser: created.user };
}

export async function authenticateCredentials(input: LoginInput) {
  const user = await getPrismaClient().user.findUnique({
    where: { email: input.email },
    include: { organization: true },
  });
  const validPassword = user?.passwordHash ? await argon2.verify(user.passwordHash, input.password) : false;
  if (!user || !validPassword || user.status !== "ACTIVE" || user.organization.status !== "ACTIVE") {
    throw new HttpError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.");
  }
  return { user, publicUser: toPublicUser(user) };
}
