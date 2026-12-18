-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "TaskType" AS ENUM ('classification', 'customer_support', 'code_generation', 'content_generation', 'data_extraction', 'summarization', 'reasoning', 'translation', 'other');

-- CreateEnum
CREATE TYPE "LlmProvider" AS ENUM ('openai', 'anthropic', 'google', 'mistral', 'deepseek', 'other_self_hosted');

-- CreateEnum
CREATE TYPE "QualityRequirement" AS ENUM ('basic', 'medium', 'high', 'critical');

-- CreateEnum
CREATE TYPE "LatencyRequirement" AS ENUM ('flexible', 'under_5s', 'under_2s', 'under_500ms');

-- CreateTable
CREATE TABLE "Analysis" (
    "id" TEXT NOT NULL,
    "publicId" TEXT NOT NULL,
    "inputSnapshot" JSONB NOT NULL,
    "resultSnapshot" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),

    CONSTRAINT "Analysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Workload" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "taskType" "TaskType" NOT NULL,
    "provider" "LlmProvider" NOT NULL,
    "modelName" TEXT NOT NULL,
    "monthlyRequests" INTEGER NOT NULL,
    "averageInputTokens" INTEGER NOT NULL,
    "averageOutputTokens" INTEGER NOT NULL,
    "cacheableInputPercentage" INTEGER NOT NULL DEFAULT 0,
    "batchEligible" BOOLEAN NOT NULL DEFAULT false,
    "qualityRequirement" "QualityRequirement" NOT NULL,
    "latencyRequirement" "LatencyRequirement" NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Workload_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Lead" (
    "id" TEXT NOT NULL,
    "analysisId" TEXT,
    "email" TEXT NOT NULL,
    "company" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Lead_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Analysis_publicId_key" ON "Analysis"("publicId");

-- CreateIndex
CREATE INDEX "Analysis_createdAt_idx" ON "Analysis"("createdAt");

-- CreateIndex
CREATE INDEX "Analysis_expiresAt_idx" ON "Analysis"("expiresAt");

-- CreateIndex
CREATE INDEX "Workload_analysisId_idx" ON "Workload"("analysisId");

-- CreateIndex
CREATE INDEX "Workload_provider_taskType_idx" ON "Workload"("provider", "taskType");

-- CreateIndex
CREATE INDEX "Lead_analysisId_idx" ON "Lead"("analysisId");

-- CreateIndex
CREATE INDEX "Lead_email_idx" ON "Lead"("email");

-- CreateIndex
CREATE INDEX "Lead_createdAt_idx" ON "Lead"("createdAt");

-- AddForeignKey
ALTER TABLE "Workload" ADD CONSTRAINT "Workload_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "Analysis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_analysisId_fkey" FOREIGN KEY ("analysisId") REFERENCES "Analysis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

