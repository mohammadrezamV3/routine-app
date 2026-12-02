-- AlterTable
ALTER TABLE "TsGroup" ADD COLUMN     "bio" TEXT,
ADD COLUMN     "icon" TEXT,
ADD COLUMN     "photo" BYTEA,
ADD COLUMN     "photoAt" TIMESTAMP(3),
ADD COLUMN     "photoMime" TEXT;

-- AlterTable
ALTER TABLE "TsGroupMember" ADD COLUMN     "chatBg" TEXT;

-- AlterTable
ALTER TABLE "TsGroupMessage" ADD COLUMN     "editedAt" TIMESTAMP(3),
ADD COLUMN     "pinnedAt" TIMESTAMP(3),
ADD COLUMN     "pinnedById" TEXT,
ADD COLUMN     "replyToId" TEXT;

-- CreateIndex
CREATE INDEX "TsGroupMessage_groupId_pinnedAt_idx" ON "TsGroupMessage"("groupId", "pinnedAt");

