-- تایم‌شیت نسخه‌ی 2: ثبت زمان شخصی + گروهی. مدل‌های قدیمی و ستون‌های تایم‌شیت روی Task برداشته می‌شن.

-- DropForeignKey
ALTER TABLE "Task" DROP CONSTRAINT IF EXISTS "Task_categoryId_fkey";
ALTER TABLE "Task" DROP CONSTRAINT IF EXISTS "Task_projectId_fkey";
ALTER TABLE "Task" DROP CONSTRAINT IF EXISTS "Task_habitId_fkey";

-- DropIndex
DROP INDEX IF EXISTS "Task_userId_day_idx";
DROP INDEX IF EXISTS "Task_userId_isTemplate_idx";
DROP INDEX IF EXISTS "Task_parentId_day_key";

-- AlterTable
ALTER TABLE "Task" DROP COLUMN "big3",
DROP COLUMN "carriedFromDay",
DROP COLUMN "categoryId",
DROP COLUMN "day",
DROP COLUMN "endMin",
DROP COLUMN "estimateMin",
DROP COLUMN "habitId",
DROP COLUMN "isTemplate",
DROP COLUMN "missedReason",
DROP COLUMN "parentId",
DROP COLUMN "projectId",
DROP COLUMN "recurrence",
DROP COLUMN "sortOrder",
DROP COLUMN "startMin",
DROP COLUMN "status";

-- DropTable
DROP TABLE "TsDayReview";
DROP TABLE "TsWorkBreak";
DROP TABLE "TsWorkDay";
DROP TABLE "TsTimeEntry";
DROP TABLE "TsHabitLog";
DROP TABLE "TsHabit";
DROP TABLE "TsProject";
DROP TABLE "TsCategory";

-- DropEnum
DROP TYPE "TsStatus";
DROP TYPE "TsEntryKind";
DROP TYPE "TsEntrySource";

-- CreateEnum
CREATE TYPE "TsGroupRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER');

-- CreateEnum
CREATE TYPE "TsEntrySource" AS ENUM ('TIMER', 'MANUAL');

-- CreateTable
CREATE TABLE "TsGroup" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "inviteCode" TEXT NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TsGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TsGroupMember" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "TsGroupRole" NOT NULL DEFAULT 'MEMBER',
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TsGroupMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TsProject" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "groupId" TEXT,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TsProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TsEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "groupId" TEXT,
    "projectId" TEXT,
    "title" TEXT NOT NULL,
    "note" TEXT,
    "routineKey" TEXT,
    "routineTitle" TEXT,
    "source" "TsEntrySource" NOT NULL DEFAULT 'TIMER',
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "day" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TsEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TsGroup_inviteCode_key" ON "TsGroup"("inviteCode");

-- CreateIndex
CREATE INDEX "TsGroupMember_userId_idx" ON "TsGroupMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "TsGroupMember_groupId_userId_key" ON "TsGroupMember"("groupId", "userId");

-- CreateIndex
CREATE INDEX "TsEntry_userId_day_idx" ON "TsEntry"("userId", "day");

-- CreateIndex
CREATE INDEX "TsEntry_userId_endedAt_idx" ON "TsEntry"("userId", "endedAt");

-- CreateIndex
CREATE INDEX "TsEntry_groupId_day_idx" ON "TsEntry"("groupId", "day");

-- CreateIndex
CREATE INDEX "TsProject_userId_idx" ON "TsProject"("userId");

-- CreateIndex
CREATE INDEX "TsProject_groupId_idx" ON "TsProject"("groupId");

-- AddForeignKey
ALTER TABLE "TsGroup" ADD CONSTRAINT "TsGroup_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsGroupMember" ADD CONSTRAINT "TsGroupMember_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TsGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsGroupMember" ADD CONSTRAINT "TsGroupMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsProject" ADD CONSTRAINT "TsProject_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TsGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsProject" ADD CONSTRAINT "TsProject_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsEntry" ADD CONSTRAINT "TsEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsEntry" ADD CONSTRAINT "TsEntry_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TsGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsEntry" ADD CONSTRAINT "TsEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "TsProject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

