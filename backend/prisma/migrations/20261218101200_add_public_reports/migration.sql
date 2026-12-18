-- AlterTable
ALTER TABLE "Analysis" ADD COLUMN     "ownerTokenHash" TEXT;

-- CreateTable
CREATE TABLE "PublicReport" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "sanitizedSnapshot" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "PublicReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PublicReport_tokenHash_key" ON "PublicReport"("tokenHash");

-- CreateIndex
CREATE INDEX "PublicReport_analysisId_idx" ON "PublicReport"("analysisId");

-- CreateIndex
CREATE INDEX "PublicReport_expiresAt_idx" ON "PublicReport"("expiresAt");

-- CreateIndex
CREATE INDEX "PublicReport_revokedAt_idx" ON "PublicReport"("revokedAt");

-- AddForeignKey
ALTER TABLE "PublicReport" ADD CONSTRAINT "PublicReport_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "Analysis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

