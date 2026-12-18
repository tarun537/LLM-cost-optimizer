import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkDatabaseHealth, disconnectPrisma, getPrismaClient } from '../src/config/prisma';
import {
  AI_EXTRACTION_MAX_OUTPUT_TOKENS,
  calculateWorstCaseMaxInputTokens,
  PrismaBudgetStore,
  reconcileDailyBudget,
  reserveDailyBudget,
} from '../src/modules/ai-intake/aiBudget.service';
import {
  calculateWorstCaseRequestCostUsd,
  getIntakeModelPricing,
} from '../src/modules/ai-intake/aiModelPricing';
import { AppError } from '../src/utils/appError';

const TEST_DATE_CONCURRENCY = '1999-01-01';
const TEST_DATE_RECONCILE = '1999-01-02';

const pgAvailable = await checkDatabaseHealth();

describe.skipIf(!pgAvailable)('PostgreSQL PrismaBudgetStore integration & concurrency', () => {
  const store = new PrismaBudgetStore();

  beforeAll(async () => {
    const prisma = getPrismaClient();
    await prisma.aiDailyUsage.deleteMany({
      where: { usageDateUtc: { in: [TEST_DATE_CONCURRENCY, TEST_DATE_RECONCILE] } },
    });
  });

  afterAll(async () => {
    const prisma = getPrismaClient();
    await prisma.aiDailyUsage.deleteMany({
      where: { usageDateUtc: { in: [TEST_DATE_CONCURRENCY, TEST_DATE_RECONCILE] } },
    });
    await disconnectPrisma();
  });

  it('enforces the $5 cap across concurrent PostgreSQL reservations using row locking', async () => {
    const prisma = getPrismaClient();
    const pricing = getIntakeModelPricing('gemini', 'gemini-3.5-flash-lite')!;
    const worstCaseUsd = calculateWorstCaseRequestCostUsd(
      pricing,
      calculateWorstCaseMaxInputTokens(2000),
      AI_EXTRACTION_MAX_OUTPUT_TOKENS,
    );

    // Seed synthetic UTC date with room for exactly 3 worst-case requests.
    await prisma.aiDailyUsage.create({
      data: {
        usageDateUtc: TEST_DATE_CONCURRENCY,
        totalSpentUsd: Number((5 - worstCaseUsd * 3).toFixed(6)),
        reservedUsd: 0,
        requestCount: 0,
        inputTokens: 0,
        outputTokens: 0,
      },
    });

    const fixedDate = new Date(`${TEST_DATE_CONCURRENCY}T12:00:00.000Z`);
    const attempts = Array.from({ length: 10 }, () =>
      reserveDailyBudget({
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        maxInputChars: 2000,
        dailyCapUsd: 5,
        now: fixedDate,
        store,
      }),
    );

    const results = await Promise.allSettled(attempts);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(3);
    expect(rejected).toHaveLength(7);
    for (const r of rejected) {
      expect(r.reason).toBeInstanceOf(AppError);
      expect((r.reason as AppError).code).toBe('AI_DAILY_BUDGET_EXCEEDED');
    }

    const row = await prisma.aiDailyUsage.findUniqueOrThrow({
      where: { usageDateUtc: TEST_DATE_CONCURRENCY },
    });
    expect(Number(row.totalSpentUsd) + Number(row.reservedUsd)).toBeLessThanOrEqual(5);
    expect(row.requestCount).toBe(3);
  });

  it('persists actual usage reconciliation in PostgreSQL', async () => {
    const prisma = getPrismaClient();
    const fixedDate = new Date(`${TEST_DATE_RECONCILE}T12:00:00.000Z`);

    const reservation = await reserveDailyBudget({
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      maxInputChars: 2000,
      dailyCapUsd: 5,
      now: fixedDate,
      store,
    });

    await reconcileDailyBudget(
      reservation,
      {
        status: 'succeeded',
        usage: { inputTokens: 1000, outputTokens: 200 },
      },
      store,
    );

    const row = await prisma.aiDailyUsage.findUniqueOrThrow({
      where: { usageDateUtc: TEST_DATE_RECONCILE },
    });
    expect(Number(row.reservedUsd)).toBe(0);
    expect(Number(row.totalSpentUsd)).toBe(0.0008);
    expect(row.inputTokens).toBe(1000);
    expect(row.outputTokens).toBe(200);
    expect(row.requestCount).toBe(1);
  });
});
