-- Authentication, session rotation, and organization reporting timezone.
ALTER TABLE "Organization"
  ADD COLUMN "timeZone" VARCHAR(64) NOT NULL DEFAULT 'Asia/Kolkata';

ALTER TABLE "User"
  ADD COLUMN "passwordHash" VARCHAR(255),
  ADD COLUMN "mustChangePassword" BOOLEAN NOT NULL DEFAULT false;

-- Email is the login identifier and each user belongs to one organization in
-- this release, so it is globally unique after application normalization.
DROP INDEX "User_organizationId_email_key";
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

ALTER TABLE "Expense"
  ADD COLUMN "lastEditedAt" TIMESTAMPTZ(6);

CREATE TABLE "Session" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "userId" UUID NOT NULL,
  "refreshTokenHash" CHAR(64) NOT NULL,
  "csrfTokenHash" CHAR(64) NOT NULL,
  "expiresAt" TIMESTAMPTZ(6) NOT NULL,
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMPTZ(6),
  "revokedAt" TIMESTAMPTZ(6),
  CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Session_refreshTokenHash_key" ON "Session"("refreshTokenHash");
CREATE INDEX "Session_organizationId_userId_revokedAt_expiresAt_idx"
  ON "Session"("organizationId", "userId", "revokedAt", "expiresAt");

ALTER TABLE "Session"
  ADD CONSTRAINT "Session_organizationId_fkey"
  FOREIGN KEY ("organizationId") REFERENCES "Organization"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "Session_organizationId_userId_fkey"
  FOREIGN KEY ("organizationId", "userId") REFERENCES "User"("organizationId", "id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
