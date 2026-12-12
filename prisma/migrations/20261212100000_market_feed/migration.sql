-- CreateTable
CREATE TABLE "market_feed_bars" (
    "symbol" TEXT NOT NULL,
    "tf" TEXT NOT NULL,
    "time" INTEGER NOT NULL,
    "o" DOUBLE PRECISION NOT NULL,
    "h" DOUBLE PRECISION NOT NULL,
    "l" DOUBLE PRECISION NOT NULL,
    "c" DOUBLE PRECISION NOT NULL,
    "v" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "market_feed_bars_pkey" PRIMARY KEY ("symbol","tf","time")
);

-- CreateTable
CREATE TABLE "market_feed_quotes" (
    "symbol" TEXT NOT NULL,
    "bid" DOUBLE PRECISION NOT NULL,
    "ask" DOUBLE PRECISION NOT NULL,
    "time" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "market_feed_quotes_pkey" PRIMARY KEY ("symbol")
);
