-- CreateEnum
CREATE TYPE "EmailDeliveryStatus" AS ENUM ('pending', 'sent', 'failed');

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "consentGranted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "consentText" TEXT NOT NULL,
ADD COLUMN     "consentTimestamp" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "emailAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "emailErrorCode" TEXT,
ADD COLUMN     "emailLastAttemptAt" TIMESTAMP(3),
ADD COLUMN     "emailSentAt" TIMESTAMP(3),
ADD COLUMN     "emailStatus" "EmailDeliveryStatus" NOT NULL DEFAULT 'pending',
ADD COLUMN     "jobTitle" TEXT,
ADD COLUMN     "name" TEXT NOT NULL,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL,
ALTER COLUMN "company" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "Lead_email_key" ON "Lead"("email");

-- CreateIndex
CREATE INDEX "Lead_emailStatus_idx" ON "Lead"("emailStatus");

