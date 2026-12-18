import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { env, MAX_HARD_DAILY_BUDGET_USD } from '../../config/env';
import { getPrismaClient } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import { AI_EXTRACTION_SYSTEM_PROMPT } from './aiIntake.prompt';
import { GEMINI_EXTRACTION_JSON_SCHEMA } from './aiIntake.schema';
import {
  calculateTokenCostUsd,
  calculateWorstCaseRequestCostUsd,
  getIntakeModelPricing,
  type IntakeModelPricing,
} from './aiModelPricing';

export const AI_EXTRACTION_MAX_OUTPUT_TOKENS = 800;

// Upper-bound serialized size of system prompt + structured JSON schema overhead.
// Using 1 token per character + safety margin gives a conservative upper bound.
const SYSTEM_AND_SCHEMA_OVERHEAD_CHARS =
  AI_EXTRACTION_SYSTEM_PROMPT.length + JSON.stringify(GEMINI_EXTRACTION_JSON_SCHEMA).length + 400;

export interface BudgetReservation {
  usageDateUtc: string;
  reservedUsd: number;
  dailyCapUsd: number;
  maxInputTokens: number;
  maxOutputTokens: number;
  pricing: IntakeModelPricing;
}

export interface BudgetUsage {
  inputTokens: number;
  outputTokens: number;
}

export interface BudgetSnapshot {
  usageDateUtc: string;
  totalSpentUsd: number;
  reservedUsd: number;
  requestCount: number;
}

export interface BudgetStore {
  reserveAtomic(params: {
    usageDateUtc: string;
    reserveUsd: number;
    dailyCapUsd: number;
  }): Promise<BudgetSnapshot | null>;
  reconcileAtomic(params: {
    usageDateUtc: string;
    reservedUsd: number;
    actualUsd: number;
    inputTokens: number;
    outputTokens: number;
  }): Promise<void>;
  rollbackAtomic(params: { usageDateUtc: string; reservedUsd: number }): Promise<void>;
}

interface RawBudgetRow {
  totalSpentUsd: Prisma.Decimal | number | string;
  reservedUsd: Prisma.Decimal | number | string;
  requestCount: number | bigint;
}

export class PrismaBudgetStore implements BudgetStore {
  async reserveAtomic(params: {
    usageDateUtc: string;
    reserveUsd: number;
    dailyCapUsd: number;
  }): Promise<BudgetSnapshot | null> {
    const prisma = getPrismaClient();
    const rowId = randomUUID();
    const reserveDecimal = params.reserveUsd.toFixed(6);
    const capDecimal = params.dailyCapUsd.toFixed(6);

    await prisma.$executeRaw`
      INSERT INTO "AiDailyUsage" (
        "id",
        "usageDateUtc",
        "totalSpentUsd",
        "reservedUsd",
        "requestCount",
        "inputTokens",
        "outputTokens",
        "createdAt",
        "updatedAt"
      )
      VALUES (
        ${rowId},
        ${params.usageDateUtc},
        0,
        0,
        0,
        0,
        0,
        NOW(),
        NOW()
      )
      ON CONFLICT ("usageDateUtc") DO NOTHING
    `;

    const rows = await prisma.$queryRaw<RawBudgetRow[]>`
      UPDATE "AiDailyUsage"
      SET
        "reservedUsd" = "reservedUsd" + CAST(${reserveDecimal} AS DECIMAL(12, 6)),
        "requestCount" = "requestCount" + 1,
        "updatedAt" = NOW()
      WHERE "usageDateUtc" = ${params.usageDateUtc}
        AND ("totalSpentUsd" + "reservedUsd" + CAST(${reserveDecimal} AS DECIMAL(12, 6)))
          <= CAST(${capDecimal} AS DECIMAL(12, 6))
      RETURNING "totalSpentUsd", "reservedUsd", "requestCount"
    `;

    if (rows.length === 0) {
      return null;
    }

    const row = rows[0];
    return {
      usageDateUtc: params.usageDateUtc,
      totalSpentUsd: Number(row.totalSpentUsd),
      reservedUsd: Number(row.reservedUsd),
      requestCount: Number(row.requestCount),
    };
  }

  async reconcileAtomic(params: {
    usageDateUtc: string;
    reservedUsd: number;
    actualUsd: number;
    inputTokens: number;
    outputTokens: number;
  }): Promise<void> {
    const prisma = getPrismaClient();
    const reserveDecimal = params.reservedUsd.toFixed(6);
    const actualDecimal = params.actualUsd.toFixed(6);

    // Record the exact actual provider charge without silently clamping it.
    await prisma.$executeRaw`
      UPDATE "AiDailyUsage"
      SET
        "reservedUsd" = GREATEST(0, "reservedUsd" - CAST(${reserveDecimal} AS DECIMAL(12, 6))),
        "totalSpentUsd" = "totalSpentUsd" + CAST(${actualDecimal} AS DECIMAL(12, 6)),
        "inputTokens" = "inputTokens" + ${Math.max(0, Math.trunc(params.inputTokens))},
        "outputTokens" = "outputTokens" + ${Math.max(0, Math.trunc(params.outputTokens))},
        "updatedAt" = NOW()
      WHERE "usageDateUtc" = ${params.usageDateUtc}
    `;
  }

  async rollbackAtomic(params: { usageDateUtc: string; reservedUsd: number }): Promise<void> {
    const prisma = getPrismaClient();
    const reserveDecimal = params.reservedUsd.toFixed(6);

    await prisma.$executeRaw`
      UPDATE "AiDailyUsage"
      SET
        "reservedUsd" = GREATEST(0, "reservedUsd" - CAST(${reserveDecimal} AS DECIMAL(12, 6))),
        "requestCount" = GREATEST(0, "requestCount" - 1),
        "updatedAt" = NOW()
      WHERE "usageDateUtc" = ${params.usageDateUtc}
    `;
  }
}

export function getUtcDateString(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

/**
 * Computes a worst-case upper bound for input tokens before calling the provider.
 * Uses 1.25 tokens/char for user input plus system prompt + JSON schema overhead.
 */
export function calculateWorstCaseMaxInputTokens(maxInputChars: number): number {
  return Math.ceil(SYSTEM_AND_SCHEMA_OVERHEAD_CHARS + Math.max(0, maxInputChars) * 1.25);
}

export interface ReserveBudgetOptions {
  provider: string;
  model: string;
  maxInputChars?: number;
  maxOutputTokens?: number;
  dailyCapUsd?: number;
  now?: Date;
  store?: BudgetStore;
}

export async function reserveDailyBudget(
  options: ReserveBudgetOptions,
): Promise<BudgetReservation> {
  const pricing = getIntakeModelPricing(options.provider, options.model);
  if (!pricing) {
    throw new AppError(
      'Configured AI intake model does not have verified pricing for budget enforcement',
      503,
      'AI_MODEL_PRICING_UNKNOWN',
    );
  }

  const dailyCapUsd = Math.min(
    options.dailyCapUsd ?? env.AI_DAILY_BUDGET_USD,
    MAX_HARD_DAILY_BUDGET_USD,
  );
  const maxInputTokens = calculateWorstCaseMaxInputTokens(
    options.maxInputChars ?? env.AI_MAX_INPUT_LENGTH,
  );
  const maxOutputTokens = options.maxOutputTokens ?? AI_EXTRACTION_MAX_OUTPUT_TOKENS;
  const reservedUsd = calculateWorstCaseRequestCostUsd(pricing, maxInputTokens, maxOutputTokens);

  if (reservedUsd <= 0) {
    throw new AppError(
      'Calculated worst-case request cost is invalid',
      503,
      'AI_BUDGET_CONFIGURATION_INVALID',
    );
  }

  const usageDateUtc = getUtcDateString(options.now);
  const store = options.store ?? new PrismaBudgetStore();

  let snapshot: BudgetSnapshot | null;
  try {
    snapshot = await store.reserveAtomic({
      usageDateUtc,
      reserveUsd: reservedUsd,
      dailyCapUsd,
    });
  } catch {
    throw new AppError(
      'AI daily budget accounting is currently unavailable',
      503,
      'AI_BUDGET_UNAVAILABLE',
    );
  }

  if (!snapshot) {
    throw new AppError(
      'Daily AI extraction spending cap ($5.00 USD per UTC day) has been reached or cannot cover this request worst-case cost. Please enter your workload manually or try again tomorrow.',
      429,
      'AI_DAILY_BUDGET_EXCEEDED',
    );
  }

  return {
    usageDateUtc,
    reservedUsd,
    dailyCapUsd,
    maxInputTokens,
    maxOutputTokens,
    pricing,
  };
}

export async function reconcileDailyBudget(
  reservation: BudgetReservation,
  outcome:
    { status: 'succeeded'; usage?: BudgetUsage } | { status: 'failed'; safeToRollback: boolean },
  store: BudgetStore = new PrismaBudgetStore(),
): Promise<void> {
  if (outcome.status === 'failed') {
    if (outcome.safeToRollback) {
      await store.rollbackAtomic({
        usageDateUtc: reservation.usageDateUtc,
        reservedUsd: reservation.reservedUsd,
      });
      return;
    }

    // Ambiguous failure or timeout: preserve the full worst-case reservation as spent.
    await store.reconcileAtomic({
      usageDateUtc: reservation.usageDateUtc,
      reservedUsd: reservation.reservedUsd,
      actualUsd: reservation.reservedUsd,
      inputTokens: 0,
      outputTokens: 0,
    });
    return;
  }

  if (!outcome.usage) {
    // Provider usage unavailable: preserve the full worst-case reservation as spent.
    await store.reconcileAtomic({
      usageDateUtc: reservation.usageDateUtc,
      reservedUsd: reservation.reservedUsd,
      actualUsd: reservation.reservedUsd,
      inputTokens: 0,
      outputTokens: 0,
    });
    return;
  }

  const actualUsd = calculateTokenCostUsd(
    reservation.pricing,
    outcome.usage.inputTokens,
    outcome.usage.outputTokens,
  );

  await store.reconcileAtomic({
    usageDateUtc: reservation.usageDateUtc,
    reservedUsd: reservation.reservedUsd,
    actualUsd,
    inputTokens: outcome.usage.inputTokens,
    outputTokens: outcome.usage.outputTokens,
  });
}
