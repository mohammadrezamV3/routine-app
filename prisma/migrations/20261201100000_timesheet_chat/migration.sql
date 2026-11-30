-- CreateEnum
CREATE TYPE "TsChatKind" AS ENUM ('TEXT', 'VOICE');

-- AlterTable
ALTER TABLE "TsGroupMember" ADD COLUMN     "lastReadAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "TsGroupMessage" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "TsChatKind" NOT NULL DEFAULT 'TEXT',
    "text" TEXT,
    "audio" BYTEA,
    "audioMime" TEXT,
    "durationSec" INTEGER,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TsGroupMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TsGroupMessage_groupId_createdAt_idx" ON "TsGroupMessage"("groupId", "createdAt");

-- AddForeignKey
ALTER TABLE "TsGroupMessage" ADD CONSTRAINT "TsGroupMessage_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "TsGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TsGroupMessage" ADD CONSTRAINT "TsGroupMessage_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

