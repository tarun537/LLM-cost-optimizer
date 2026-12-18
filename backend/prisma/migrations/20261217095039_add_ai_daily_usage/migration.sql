-- CreateTable
CREATE TABLE "AiDailyUsage" (
    "id" TEXT NOT NULL,
    "usageDateUtc" TEXT NOT NULL,
    "totalSpentUsd" DECIMAL(12,6) NOT NULL DEFAULT 0,
    "reservedUsd" DECIMAL(12,6) NOT NULL DEFAULT 0,
    "requestCount" INTEGER NOT NULL DEFAULT 0,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiDailyUsage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AiDailyUsage_usageDateUtc_key" ON "AiDailyUsage"("usageDateUtc");

-- CreateIndex
CREATE INDEX "AiDailyUsage_usageDateUtc_idx" ON "AiDailyUsage"("usageDateUtc");
