-- CreateEnum
CREATE TYPE "TsStatus" AS ENUM ('TODO', 'DOING', 'DONE', 'MISSED');

-- CreateEnum
CREATE TYPE "TsEntryKind" AS ENUM ('WORK', 'FOCUS', 'BREAK');

-- CreateEnum
CREATE TYPE "TsEntrySource" AS ENUM ('TIMER', 'MANUAL', 'POMODORO');

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "big3" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "carriedFromDay" TEXT,
ADD COLUMN     "categoryId" TEXT,
ADD COLUMN     "day" TEXT,
ADD COLUMN     "endMin" INTEGER,
ADD COLUMN     "estimateMin" INTEGER,
ADD COLUMN     "habitId" TEXT,
ADD COLUMN     "isTemplate" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "missedReason" TEXT,
ADD COLUMN     "parentId" TEXT,
ADD COLUMN     "projectId" TEXT,
ADD COLUMN     "recurrence" JSONB,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "startMin" INTEGER,
ADD COLUMN     "status" "TsStatus" NOT NULL DEFAULT 'TODO',
ALTER COLUMN "priority" SET DEFAULT 1;

-- CreateTable
CREATE TABLE "TsCategory" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "icon" TEXT,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TsCategory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TsProject" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TsProject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TsHabit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "goal" TEXT,
    "icon" TEXT,
    "color" TEXT NOT NULL,
    "targetPerWeek" INTEGER NOT NULL DEFAULT 7,
    "days" INTEGER[],
    "categoryId" TEXT,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TsHabit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TsHabitLog" (
    "id" TEXT NOT NULL,
    "habitId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "done" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TsHabitLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TsTimeEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "TsEntryKind" NOT NULL DEFAULT 'WORK',
    "source" "TsEntrySource" NOT NULL DEFAULT 'TIMER',
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),
    "day" TEXT NOT NULL,
    "categoryId" TEXT,
    "projectId" TEXT,
    "taskId" TEXT,
    "note" TEXT,
    "plannedMin" INTEGER,
    "completed" BOOLEAN NOT NULL DEFAULT true,
    "productive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TsTimeEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TsWorkDay" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "clockIn" TIMESTAMP(3),
    "clockOut" TIMESTAMP(3),
    "note" TEXT,
    "manual" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TsWorkDay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TsWorkBreak" (
    "id" TEXT NOT NULL,
    "workDayId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3),

    CONSTRAINT "TsWorkBreak_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TsDayReview" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "mood" INTEGER,
    "energy" INTEGER,
    "focus" INTEGER,
    "rating" INTEGER,
    "positives" TEXT,
    "negatives" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TsDayReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TsCategory_userId_idx" ON "TsCategory"("userId");

-- CreateIndex
CREATE INDEX "TsProject_userId_idx" ON "TsProject"("userId");

-- CreateIndex
CREATE INDEX "TsHabit_userId_idx" ON "TsHabit"("userId");

-- CreateIndex
CREATE INDEX "TsHabitLog_userId_day_idx" ON "TsHabitLog"("userId", "day");

-- CreateIndex
CREATE UNIQUE INDEX "TsHabitLog_habitId_day_key" ON "TsHabitLog"("habitId", "day");

-- CreateIndex
CREATE INDEX "TsTimeEntry_userId_day_idx" ON "TsTimeEntry"("userId", "day");

-- CreateIndex
CREATE INDEX "TsTimeEntry_userId_endedAt_idx" ON "TsTimeEntry"("userId", "endedAt");

-- CreateIndex
CREATE UNIQUE INDEX "TsWorkDay_userId_day_key" ON "TsWorkDay"("userId", "day");

-- CreateIndex
CREATE INDEX "TsWorkBreak_workDayId_idx" ON "TsWorkBreak"("workDayId");

-- CreateIndex
CREATE UNIQUE INDEX "TsDayReview_userId_day_key" ON "TsDayReview"("userId", "day");

-- CreateIndex
CREATE INDEX "Task_userId_day_idx" ON "Task"("userId", "day");

-- CreateIndex
CREATE INDEX "Task_userId_isTemplate_idx" ON "Task"("userId", "isTemplate");

-- CreateIndex
CREATE UNIQUE INDEX "Task_parentId_day_key" ON "Task"("parentId", "day");

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "TsCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "TsProject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Task" ADD CONSTRAINT "Task_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "TsHabit"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsCategory" ADD CONSTRAINT "TsCategory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsProject" ADD CONSTRAINT "TsProject_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsHabit" ADD CONSTRAINT "TsHabit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsHabit" ADD CONSTRAINT "TsHabit_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "TsCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsHabitLog" ADD CONSTRAINT "TsHabitLog_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "TsHabit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsTimeEntry" ADD CONSTRAINT "TsTimeEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsTimeEntry" ADD CONSTRAINT "TsTimeEntry_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "TsCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsTimeEntry" ADD CONSTRAINT "TsTimeEntry_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "TsProject"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsTimeEntry" ADD CONSTRAINT "TsTimeEntry_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsWorkDay" ADD CONSTRAINT "TsWorkDay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsWorkBreak" ADD CONSTRAINT "TsWorkBreak_workDayId_fkey" FOREIGN KEY ("workDayId") REFERENCES "TsWorkDay"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsDayReview" ADD CONSTRAINT "TsDayReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

