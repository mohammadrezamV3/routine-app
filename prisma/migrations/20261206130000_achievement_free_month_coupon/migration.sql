-- AlterTable
ALTER TABLE "DiscountCode" ADD COLUMN "ownerUserId" TEXT,
ADD COLUMN "durationMonths" INTEGER,
ADD COLUMN "usedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "AchievementReward" ADD COLUMN "discountCodeId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "AchievementReward_discountCodeId_key" ON "AchievementReward"("discountCodeId");

-- CreateIndex
CREATE INDEX "DiscountCode_ownerUserId_idx" ON "DiscountCode"("ownerUserId");
