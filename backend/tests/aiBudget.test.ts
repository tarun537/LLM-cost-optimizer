import { describe, expect, it } from 'vitest';
import {
  AI_EXTRACTION_MAX_OUTPUT_TOKENS,
  calculateWorstCaseMaxInputTokens,
  reconcileDailyBudget,
  reserveDailyBudget,
  type BudgetSnapshot,
  type BudgetStore,
} from '../src/modules/ai-intake/aiBudget.service';
import {
  calculateWorstCaseRequestCostUsd,
  getIntakeModelPricing,
} from '../src/modules/ai-intake/aiModelPricing';
import { AppError } from '../src/utils/appError';

class InMemoryTransactionalBudgetStore implements BudgetStore {
  public rows = new Map<
    string,
    {
      totalSpentUsd: number;
      reservedUsd: number;
      requestCount: number;
      inputTokens: number;
      outputTokens: number;
    }
  >();
  private queue: Promise<void> = Promise.resolve();

  private serialize<T>(fn: () => T): Promise<T> {
    const next = this.queue.then(fn, fn);
    this.queue = next.then(
      () => undefined,
      () => undefined,
    );
    return next;
  }

  async reserveAtomic(params: {
    usageDateUtc: string;
    reserveUsd: number;
    dailyCapUsd: number;
  }): Promise<BudgetSnapshot | null> {
    return this.serialize(() => {
      const existing = this.rows.get(params.usageDateUtc) ?? {
        totalSpentUsd: 0,
        reservedUsd: 0,
        requestCount: 0,
        inputTokens: 0,
        outputTokens: 0,
      };

      const projected = Number(
        (existing.totalSpentUsd + existing.reservedUsd + params.reserveUsd).toFixed(6),
      );
      if (projected > params.dailyCapUsd) {
        this.rows.set(params.usageDateUtc, existing);
        return null;
      }

      const updated = {
        ...existing,
        reservedUsd: Number((existing.reservedUsd + params.reserveUsd).toFixed(6)),
        requestCount: existing.requestCount + 1,
      };
      this.rows.set(params.usageDateUtc, updated);

      return {
        usageDateUtc: params.usageDateUtc,
        totalSpentUsd: updated.totalSpentUsd,
        reservedUsd: updated.reservedUsd,
        requestCount: updated.requestCount,
      };
    });
  }

  async reconcileAtomic(params: {
    usageDateUtc: string;
    reservedUsd: number;
    actualUsd: number;
    inputTokens: number;
    outputTokens: number;
  }): Promise<void> {
    return this.serialize(() => {
      const existing = this.rows.get(params.usageDateUtc);
      if (!existing) {
        return;
      }
      const remainingReserved = Math.max(
        0,
        Number((existing.reservedUsd - params.reservedUsd).toFixed(6)),
      );
      // Record exact actualUsd without silently clamping.
      const newTotal = Number((existing.totalSpentUsd + params.actualUsd).toFixed(6));

      this.rows.set(params.usageDateUtc, {
        ...existing,
        reservedUsd: remainingReserved,
        totalSpentUsd: newTotal,
        inputTokens: existing.inputTokens + params.inputTokens,
        outputTokens: existing.outputTokens + params.outputTokens,
      });
    });
  }

  async rollbackAtomic(params: { usageDateUtc: string; reservedUsd: number }): Promise<void> {
    return this.serialize(() => {
      const existing = this.rows.get(params.usageDateUtc);
      if (!existing) {
        return;
      }
      this.rows.set(params.usageDateUtc, {
        ...existing,
        reservedUsd: Math.max(0, Number((existing.reservedUsd - params.reservedUsd).toFixed(6))),
        requestCount: Math.max(0, existing.requestCount - 1),
      });
    });
  }
}

describe('Daily AI budget accounting ($5/day UTC worst-case cap)', () => {
  it('computes and reserves exact worst-case input and output token cost for Gemini 3.5 Flash-Lite', async () => {
    const store = new InMemoryTransactionalBudgetStore();
    const now = new Date('2026-12-17T10:00:00.000Z');
    const maxInputChars = 2000;

    const pricing = getIntakeModelPricing('gemini', 'gemini-3.5-flash-lite')!;
    const expectedMaxInputTokens = calculateWorstCaseMaxInputTokens(maxInputChars);
    const expectedWorstCaseUsd = calculateWorstCaseRequestCostUsd(
      pricing,
      expectedMaxInputTokens,
      AI_EXTRACTION_MAX_OUTPUT_TOKENS,
    );

    const reservation = await reserveDailyBudget({
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      maxInputChars,
      dailyCapUsd: 5,
      now,
      store,
    });

    expect(reservation.usageDateUtc).toBe('2026-12-17');
    expect(reservation.maxInputTokens).toBe(expectedMaxInputTokens);
    expect(reservation.maxOutputTokens).toBe(AI_EXTRACTION_MAX_OUTPUT_TOKENS);
    expect(reservation.reservedUsd).toBe(expectedWorstCaseUsd);

    const row = store.rows.get('2026-12-17');
    expect(row?.reservedUsd).toBe(expectedWorstCaseUsd);
    expect(row?.requestCount).toBe(1);
  });

  it('rejects request when worst-case cost exceeds remaining daily budget', async () => {
    const store = new InMemoryTransactionalBudgetStore();
    const pricing = getIntakeModelPricing('gemini', 'gemini-3.5-flash-lite')!;
    const maxInputTokens = calculateWorstCaseMaxInputTokens(2000);
    const worstCaseUsd = calculateWorstCaseRequestCostUsd(
      pricing,
      maxInputTokens,
      AI_EXTRACTION_MAX_OUTPUT_TOKENS,
    );

    // Leave strictly less than one worst-case request cost remaining before $5.00
    store.rows.set('2026-12-17', {
      totalSpentUsd: Number((5 - worstCaseUsd + 0.0001).toFixed(6)),
      reservedUsd: 0,
      requestCount: 100,
      inputTokens: 100000,
      outputTokens: 50000,
    });

    await expect(
      reserveDailyBudget({
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        maxInputChars: 2000,
        dailyCapUsd: 5,
        now: new Date('2026-12-17T12:00:00.000Z'),
        store,
      }),
    ).rejects.toMatchObject({
      statusCode: 429,
      code: 'AI_DAILY_BUDGET_EXCEEDED',
    });
  });

  it('handles concurrent budget reservations without exceeding the daily cap', async () => {
    const store = new InMemoryTransactionalBudgetStore();
    const pricing = getIntakeModelPricing('gemini', 'gemini-3.5-flash-lite')!;
    const maxInputTokens = calculateWorstCaseMaxInputTokens(2000);
    const worstCaseUsd = calculateWorstCaseRequestCostUsd(
      pricing,
      maxInputTokens,
      AI_EXTRACTION_MAX_OUTPUT_TOKENS,
    );

    // Leave room for exactly 3 worst-case requests.
    store.rows.set('2026-12-17', {
      totalSpentUsd: Number((5 - worstCaseUsd * 3).toFixed(6)),
      reservedUsd: 0,
      requestCount: 50,
      inputTokens: 0,
      outputTokens: 0,
    });

    const now = new Date('2026-12-17T14:00:00.000Z');
    const attempts = Array.from({ length: 10 }, () =>
      reserveDailyBudget({
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        maxInputChars: 2000,
        dailyCapUsd: 5,
        now,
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

    const row = store.rows.get('2026-12-17')!;
    expect(Number((row.totalSpentUsd + row.reservedUsd).toFixed(6))).toBeLessThanOrEqual(5);
  });

  it('rolls back reservation on safe pre-inference provider failure', async () => {
    const store = new InMemoryTransactionalBudgetStore();
    const now = new Date('2026-12-17T10:00:00.000Z');

    const reservation = await reserveDailyBudget({
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      now,
      store,
    });

    await reconcileDailyBudget(reservation, { status: 'failed', safeToRollback: true }, store);

    const row = store.rows.get('2026-12-17')!;
    expect(row.reservedUsd).toBe(0);
    expect(row.totalSpentUsd).toBe(0);
    expect(row.requestCount).toBe(0);
  });

  it('preserves full worst-case reservation when usage is unavailable or failure is ambiguous', async () => {
    const store = new InMemoryTransactionalBudgetStore();
    const now = new Date('2026-12-17T10:00:00.000Z');

    const reservation1 = await reserveDailyBudget({
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      now,
      store,
    });
    await reconcileDailyBudget(reservation1, { status: 'failed', safeToRollback: false }, store);

    const reservation2 = await reserveDailyBudget({
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      now,
      store,
    });
    await reconcileDailyBudget(reservation2, { status: 'succeeded', usage: undefined }, store);

    const row = store.rows.get('2026-12-17')!;
    expect(row.reservedUsd).toBe(0);
    expect(row.totalSpentUsd).toBe(
      Number((reservation1.reservedUsd + reservation2.reservedUsd).toFixed(6)),
    );
    expect(row.requestCount).toBe(2);
  });

  it('reconciles actual usage tokens and cost honestly without silently clamping external overages', async () => {
    const store = new InMemoryTransactionalBudgetStore();
    const now = new Date('2026-12-17T10:00:00.000Z');

    const reservation = await reserveDailyBudget({
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      now,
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

    const row = store.rows.get('2026-12-17')!;
    // gemini-3.5-flash-lite: 1000 * 0.30/1M + 200 * 2.50/1M = 0.0003 + 0.0005 = 0.0008
    expect(row.reservedUsd).toBe(0);
    expect(row.totalSpentUsd).toBe(0.0008);
    expect(row.inputTokens).toBe(1000);
    expect(row.outputTokens).toBe(200);

    // If an external provider ever reports usage costing more than reserved near the cap,
    // totalSpentUsd records the true external cost honestly rather than pretending it was <= 5.00.
    const pricing = getIntakeModelPricing('gemini', 'gemini-3.5-flash-lite')!;
    store.rows.set('2026-12-18', {
      totalSpentUsd: 4.99,
      reservedUsd: 0.005,
      requestCount: 10,
      inputTokens: 0,
      outputTokens: 0,
    });
    await reconcileDailyBudget(
      {
        usageDateUtc: '2026-12-18',
        reservedUsd: 0.005,
        dailyCapUsd: 5,
        maxInputTokens: 1000,
        maxOutputTokens: 800,
        pricing,
      },
      {
        status: 'succeeded',
        // Cost = 10,000 * 0.30/1M + 10,000 * 2.50/1M = 0.003 + 0.025 = 0.028
        usage: { inputTokens: 10000, outputTokens: 10000 },
      },
      store,
    );

    const boundaryRow = store.rows.get('2026-12-18')!;
    expect(boundaryRow.reservedUsd).toBe(0);
    expect(boundaryRow.totalSpentUsd).toBe(5.018);

    // Subsequent reservation on 2026-12-18 is now strictly rejected.
    await expect(
      reserveDailyBudget({
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        now: new Date('2026-12-18T12:00:00.000Z'),
        store,
      }),
    ).rejects.toMatchObject({ code: 'AI_DAILY_BUDGET_EXCEEDED' });
  });

  it('fails closed when configured model pricing is unknown', async () => {
    const store = new InMemoryTransactionalBudgetStore();

    await expect(
      reserveDailyBudget({
        provider: 'gemini',
        model: 'gemini-unknown-model',
        store,
      }),
    ).rejects.toMatchObject({
      statusCode: 503,
      code: 'AI_MODEL_PRICING_UNKNOWN',
    });
  });

  it('blocks AI request with 503 AI_BUDGET_UNAVAILABLE when database accounting fails', async () => {
    const failingStore: BudgetStore = {
      async reserveAtomic() {
        throw new Error('PostgreSQL connection lost');
      },
      async reconcileAtomic() {
        throw new Error('PostgreSQL connection lost');
      },
      async rollbackAtomic() {
        throw new Error('PostgreSQL connection lost');
      },
    };

    await expect(
      reserveDailyBudget({
        provider: 'gemini',
        model: 'gemini-3.5-flash-lite',
        store: failingStore,
      }),
    ).rejects.toMatchObject({
      statusCode: 503,
      code: 'AI_BUDGET_UNAVAILABLE',
    });
  });
});
