import express from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../src/middleware/errorHandler';
import { notFoundHandler } from '../src/middleware/notFoundHandler';
import { type BudgetSnapshot, type BudgetStore } from '../src/modules/ai-intake/aiBudget.service';
import { createAiIntakeRouter } from '../src/modules/ai-intake/aiIntake.routes';
import { LlmProviderError, type LlmExtractionProvider } from '../src/modules/ai-intake/llmProvider';

function createMockBudgetStore(initialSpentUsd = 0): BudgetStore & {
  spentUsd: number;
  reservedUsd: number;
  rollbackCount: number;
} {
  const state = {
    spentUsd: initialSpentUsd,
    reservedUsd: 0,
    rollbackCount: 0,
    async reserveAtomic(params: {
      usageDateUtc: string;
      reserveUsd: number;
      dailyCapUsd: number;
    }): Promise<BudgetSnapshot | null> {
      if (state.spentUsd + state.reservedUsd + params.reserveUsd > params.dailyCapUsd) {
        return null;
      }
      state.reservedUsd = Number((state.reservedUsd + params.reserveUsd).toFixed(6));
      return {
        usageDateUtc: params.usageDateUtc,
        totalSpentUsd: state.spentUsd,
        reservedUsd: state.reservedUsd,
        requestCount: 1,
      };
    },
    async reconcileAtomic(params: { reservedUsd: number; actualUsd: number }): Promise<void> {
      state.reservedUsd = Math.max(0, Number((state.reservedUsd - params.reservedUsd).toFixed(6)));
      state.spentUsd = Number((state.spentUsd + params.actualUsd).toFixed(6));
    },
    async rollbackAtomic(params: { reservedUsd: number }): Promise<void> {
      state.reservedUsd = Math.max(0, Number((state.reservedUsd - params.reservedUsd).toFixed(6)));
      state.rollbackCount += 1;
    },
  };

  return state;
}

function buildAiTestApp(options: {
  provider?: LlmExtractionProvider;
  budgetStore?: BudgetStore;
  llmProviderName?: string;
  llmApiKey?: string;
  llmModel?: string;
  maxInputLength?: number;
  rateLimitMaxRequests?: number;
}) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  const { router, rateLimiter } = createAiIntakeRouter({
    maxInputLength: options.maxInputLength ?? 2000,
    rateLimitWindowMs: 60000,
    rateLimitMaxRequests: options.rateLimitMaxRequests ?? 10,
    deps: {
      provider: options.provider,
      budgetStore: options.budgetStore ?? createMockBudgetStore(),
      llmProviderName: options.llmProviderName ?? 'gemini',
      llmApiKey: options.llmApiKey !== undefined ? options.llmApiKey : 'test-api-key',
      llmModel: options.llmModel ?? 'gemini-3.5-flash-lite',
      maxInputChars: options.maxInputLength ?? 2000,
    },
  });

  app.use('/api/ai-intake', router);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, rateLimiter };
}

const VALID_DESCRIPTION =
  'We receive around 200,000 customer support requests each month. Each request contains approximately 1,500 input tokens and produces around 300 output tokens. We currently use GPT-4o. Around 40% of the input is repeated context and could potentially be cached. Responses should be returned within two seconds. We require high-quality answers.';

describe('POST /api/ai-intake/extract', () => {
  it('returns validated structured workload extraction without calculating pricing or savings', async () => {
    const budgetStore = createMockBudgetStore();
    const provider: LlmExtractionProvider = {
      extractWorkloadJson: vi.fn().mockResolvedValueOnce({
        rawText: JSON.stringify({
          name: 'Customer Support',
          taskType: 'customer_support',
          provider: 'openai',
          modelName: 'gpt-4o',
          monthlyRequests: 200000,
          averageInputTokens: 1500,
          averageOutputTokens: 300,
          cacheableInputPercentage: 40,
          batchEligible: false,
          qualityRequirement: 'high',
          latencyRequirement: 'under_2s',
          notes: null,
          confidence: 0.92,
          uncertainFields: [],
          clarificationQuestions: [],
        }),
        usage: { inputTokens: 450, outputTokens: 120 },
      }),
    };

    const { app } = buildAiTestApp({ provider, budgetStore });

    const response = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: VALID_DESCRIPTION });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.workload).toEqual({
      name: 'Customer Support',
      taskType: 'customer_support',
      provider: 'openai',
      modelName: 'gpt-4o',
      monthlyRequests: 200000,
      averageInputTokens: 1500,
      averageOutputTokens: 300,
      cacheableInputPercentage: 40,
      batchEligible: false,
      qualityRequirement: 'high',
      latencyRequirement: 'under_2s',
      notes: '',
    });
    expect(response.body.data.workload.id).toBeUndefined();
    expect(response.body.data.confidence).toBe(0.92);
    expect(response.body.data.missingFields).toEqual([]);
    // gemini-3.5-flash-lite: 450 * 0.30/1M + 120 * 2.50/1M = 0.000135 + 0.0003 = 0.000435
    expect(budgetStore.spentUsd).toBe(0.000435);
    expect(budgetStore.reservedUsd).toBe(0);
  });

  it('applies conservative defaults and tracks missingFields when LLM returns nulls', async () => {
    const provider: LlmExtractionProvider = {
      extractWorkloadJson: vi.fn().mockResolvedValueOnce({
        rawText: JSON.stringify({
          name: 'Ticket Classifier',
          taskType: 'classification',
          provider: null,
          modelName: null,
          monthlyRequests: 50000,
          averageInputTokens: null,
          averageOutputTokens: null,
          cacheableInputPercentage: null,
          batchEligible: null,
          qualityRequirement: 'medium',
          latencyRequirement: null,
          notes: null,
          confidence: 0.55,
          uncertainFields: ['latencyRequirement'],
          clarificationQuestions: ['Which model and provider do you currently use?'],
        }),
        usage: { inputTokens: 300, outputTokens: 90 },
      }),
    };

    const { app } = buildAiTestApp({ provider });

    const response = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: 'We classify 50,000 support tickets per month with medium quality.' });

    expect(response.status).toBe(200);
    expect(response.body.data.missingFields).toContain('provider');
    expect(response.body.data.missingFields).toContain('modelName');
    expect(response.body.data.missingFields).toContain('averageInputTokens');
    expect(response.body.data.workload.provider).toBe('other_self_hosted');
    expect(response.body.data.workload.modelName).toBe('unspecified');
    expect(response.body.data.clarificationQuestions.length).toBeGreaterThanOrEqual(1);
  });

  it('rejects malformed LLM JSON output with 422 AI_INVALID_OUTPUT', async () => {
    const provider: LlmExtractionProvider = {
      extractWorkloadJson: vi.fn().mockResolvedValueOnce({
        rawText: '{not-valid-json',
        usage: { inputTokens: 200, outputTokens: 20 },
      }),
    };

    const { app } = buildAiTestApp({ provider });

    const response = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: VALID_DESCRIPTION });

    expect(response.status).toBe(422);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('AI_INVALID_OUTPUT');
  });

  it('rejects invalid enum output from LLM with 422 AI_INVALID_OUTPUT', async () => {
    const provider: LlmExtractionProvider = {
      extractWorkloadJson: vi.fn().mockResolvedValueOnce({
        rawText: JSON.stringify({
          name: 'Support',
          taskType: 'not_a_real_task_type',
          provider: 'openai',
          modelName: 'gpt-4o',
          monthlyRequests: 1000,
          averageInputTokens: 500,
          averageOutputTokens: 200,
          cacheableInputPercentage: 0,
          batchEligible: false,
          qualityRequirement: 'high',
          latencyRequirement: 'under_2s',
          notes: null,
          confidence: 0.8,
          uncertainFields: [],
          clarificationQuestions: [],
        }),
      }),
    };

    const { app } = buildAiTestApp({ provider });

    const response = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: VALID_DESCRIPTION });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('AI_INVALID_OUTPUT');
  });

  it('rejects negative or non-integer numeric values from LLM with 422 AI_INVALID_OUTPUT', async () => {
    const provider: LlmExtractionProvider = {
      extractWorkloadJson: vi.fn().mockResolvedValueOnce({
        rawText: JSON.stringify({
          name: 'Support',
          taskType: 'customer_support',
          provider: 'openai',
          modelName: 'gpt-4o',
          monthlyRequests: -500,
          averageInputTokens: 120.5,
          averageOutputTokens: 200,
          cacheableInputPercentage: 150,
          batchEligible: false,
          qualityRequirement: 'high',
          latencyRequirement: 'under_2s',
          notes: null,
          confidence: 0.8,
          uncertainFields: [],
          clarificationQuestions: [],
        }),
      }),
    };

    const { app } = buildAiTestApp({ provider });

    const response = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: VALID_DESCRIPTION });

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('AI_INVALID_OUTPUT');
  });

  it('returns 503 AI_NOT_CONFIGURED when LLM_API_KEY is missing without crashing', async () => {
    const budgetStore = createMockBudgetStore();
    const { app } = buildAiTestApp({ llmApiKey: '', budgetStore });

    const response = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: VALID_DESCRIPTION });

    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('AI_NOT_CONFIGURED');
    expect(budgetStore.reservedUsd).toBe(0);
  });

  it('maps provider authentication failures to 503 AI_PROVIDER_AUTH_FAILED and rolls back budget', async () => {
    const budgetStore = createMockBudgetStore();
    const provider: LlmExtractionProvider = {
      extractWorkloadJson: vi
        .fn()
        .mockRejectedValueOnce(
          new LlmProviderError(
            'AI provider authentication failed.',
            503,
            'AI_PROVIDER_AUTH_FAILED',
            true,
          ),
        ),
    };

    const { app } = buildAiTestApp({ provider, budgetStore });

    const response = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: VALID_DESCRIPTION });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('AI_PROVIDER_AUTH_FAILED');
    expect(budgetStore.rollbackCount).toBe(1);
    expect(budgetStore.reservedUsd).toBe(0);
  });

  it('maps provider rate limits to 429 AI_PROVIDER_RATE_LIMITED and rolls back budget', async () => {
    const budgetStore = createMockBudgetStore();
    const provider: LlmExtractionProvider = {
      extractWorkloadJson: vi
        .fn()
        .mockRejectedValueOnce(
          new LlmProviderError(
            'AI provider rate limit exceeded.',
            429,
            'AI_PROVIDER_RATE_LIMITED',
            true,
          ),
        ),
    };

    const { app } = buildAiTestApp({ provider, budgetStore });

    const response = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: VALID_DESCRIPTION });

    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('AI_PROVIDER_RATE_LIMITED');
    expect(budgetStore.rollbackCount).toBe(1);
  });

  it('rejects descriptions exceeding maximum input length with 400 VALIDATION_ERROR', async () => {
    const provider: LlmExtractionProvider = {
      extractWorkloadJson: vi.fn(),
    };
    const { app } = buildAiTestApp({ provider, maxInputLength: 100 });

    const response = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: 'a'.repeat(101) });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(provider.extractWorkloadJson).not.toHaveBeenCalled();
  });

  it('rejects non-JSON Content-Type with 415 UNSUPPORTED_MEDIA_TYPE', async () => {
    const { app } = buildAiTestApp({});

    const response = await request(app)
      .post('/api/ai-intake/extract')
      .set('Content-Type', 'text/plain')
      .send('hello world workload description');

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });

  it('enforces per-IP rate limiting with 429 AI_RATE_LIMIT_EXCEEDED', async () => {
    const provider: LlmExtractionProvider = {
      extractWorkloadJson: vi.fn().mockResolvedValue({
        rawText: JSON.stringify({
          name: 'Support',
          taskType: 'customer_support',
          provider: 'openai',
          modelName: 'gpt-4o',
          monthlyRequests: 1000,
          averageInputTokens: 500,
          averageOutputTokens: 200,
          cacheableInputPercentage: 0,
          batchEligible: false,
          qualityRequirement: 'high',
          latencyRequirement: 'under_2s',
          notes: null,
          confidence: 0.9,
          uncertainFields: [],
          clarificationQuestions: [],
        }),
        usage: { inputTokens: 100, outputTokens: 50 },
      }),
    };

    const { app } = buildAiTestApp({ provider, rateLimitMaxRequests: 2 });

    const first = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: VALID_DESCRIPTION });
    const second = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: VALID_DESCRIPTION });
    const third = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: VALID_DESCRIPTION });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('AI_RATE_LIMIT_EXCEEDED');
    expect(third.headers['retry-after']).toBeDefined();
  });

  it('rejects unsupported LLM_PROVIDER with 503 AI_PROVIDER_UNSUPPORTED without reserving budget', async () => {
    const budgetStore = createMockBudgetStore();
    const { app } = buildAiTestApp({
      llmProviderName: 'unknown-provider',
      budgetStore,
    });

    const response = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: VALID_DESCRIPTION });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('AI_PROVIDER_UNSUPPORTED');
    expect(budgetStore.reservedUsd).toBe(0);
  });

  it('fails closed with 503 AI_MODEL_PRICING_UNKNOWN when model pricing is not verified', async () => {
    const budgetStore = createMockBudgetStore();
    const { app } = buildAiTestApp({
      llmProviderName: 'gemini',
      llmModel: 'gemini-unverified-preview',
      budgetStore,
    });

    const response = await request(app)
      .post('/api/ai-intake/extract')
      .send({ description: VALID_DESCRIPTION });

    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('AI_MODEL_PRICING_UNKNOWN');
    expect(budgetStore.reservedUsd).toBe(0);
  });
});
