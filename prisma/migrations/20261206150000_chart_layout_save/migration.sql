-- CreateTable
CREATE TABLE "ChartLayoutSave" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChartLayoutSave_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ChartLayoutSave_userId_symbol_key" ON "ChartLayoutSave"("userId", "symbol");

-- AddForeignKey
ALTER TABLE "ChartLayoutSave" ADD CONSTRAINT "ChartLayoutSave_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
