import type { Session, UserRole } from "../../../../src/generated/prisma/client.js";

declare module "express-serve-static-core" {
  interface Request {
    auth?: {
      userId: string;
      organizationId: string;
      role: UserRole;
      sessionId: string;
      mustChangePassword: boolean;
    };
    authSession?: Session;
  }
}
