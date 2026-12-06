-- CreateTable
CREATE TABLE "CustomIndicator" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "source" TEXT NOT NULL,
    "overlay" BOOLEAN NOT NULL DEFAULT false,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "usesCount" INTEGER NOT NULL DEFAULT 0,
    "likesCount" INTEGER NOT NULL DEFAULT 0,
    "hiddenByAdmin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CustomIndicator_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomIndicatorLike" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "indicatorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomIndicatorLike_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CustomIndicatorReport" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "indicatorId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CustomIndicatorReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CustomIndicator_isPublic_hiddenByAdmin_likesCount_idx" ON "CustomIndicator"("isPublic", "hiddenByAdmin", "likesCount");

-- CreateIndex
CREATE INDEX "CustomIndicator_userId_idx" ON "CustomIndicator"("userId");

-- CreateIndex
CREATE INDEX "CustomIndicatorLike_indicatorId_idx" ON "CustomIndicatorLike"("indicatorId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomIndicatorLike_userId_indicatorId_key" ON "CustomIndicatorLike"("userId", "indicatorId");

-- CreateIndex
CREATE INDEX "CustomIndicatorReport_indicatorId_idx" ON "CustomIndicatorReport"("indicatorId");

-- CreateIndex
CREATE UNIQUE INDEX "CustomIndicatorReport_userId_indicatorId_key" ON "CustomIndicatorReport"("userId", "indicatorId");

-- AddForeignKey
ALTER TABLE "CustomIndicator" ADD CONSTRAINT "CustomIndicator_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomIndicatorLike" ADD CONSTRAINT "CustomIndicatorLike_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomIndicatorLike" ADD CONSTRAINT "CustomIndicatorLike_indicatorId_fkey" FOREIGN KEY ("indicatorId") REFERENCES "CustomIndicator"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomIndicatorReport" ADD CONSTRAINT "CustomIndicatorReport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CustomIndicatorReport" ADD CONSTRAINT "CustomIndicatorReport_indicatorId_fkey" FOREIGN KEY ("indicatorId") REFERENCES "CustomIndicator"("id") ON DELETE CASCADE ON UPDATE CASCADE;
