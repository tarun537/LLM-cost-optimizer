import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

describe('POST /api/cost-engine/analyze API', () => {
  const app = createApp();

  const validWorkload = {
    id: 'wl-api-1',
    name: 'Support Triage',
    taskType: 'customer_support',
    provider: 'openai',
    modelName: 'gpt-4o',
    monthlyRequests: 100000,
    averageInputTokens: 2000,
    averageOutputTokens: 400,
    cacheableInputPercentage: 50,
    batchEligible: false,
    qualityRequirement: 'high',
    latencyRequirement: 'under_2s',
  };

  it('analyzes multi-workload payload and returns complete deterministic breakdown', async () => {
    const response = await request(app)
      .post('/api/cost-engine/analyze')
      .send({
        workloads: [
          validWorkload,
          {
            ...validWorkload,
            id: 'wl-api-2',
            name: 'Gemini Extractor',
            provider: 'google',
            modelName: 'gemini-3.5-flash-lite',
            batchEligible: true,
          },
        ],
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.currency).toBe('USD');
    expect(response.body.data.totals.workloadCount).toBe(2);
    expect(response.body.data.totals.baselineMonthlyCostUsd).toBeGreaterThan(0);
    expect(response.body.data.totals.optimizedMonthlyCostUsd).toBeLessThan(
      response.body.data.totals.baselineMonthlyCostUsd,
    );
    expect(response.body.data.totals.potentialAdditionalMonthlySavingsUsd).toBeGreaterThan(0);
    expect(response.body.data.suitabilityDisclaimer).toMatch(/estimates/i);
    expect(response.body.data.workloads).toHaveLength(2);
    expect(response.body.data.workloads[0].appliedLevers).not.toContain('model_downgrade');
    expect(response.body.data.workloads[0].alternativeGroups.conditional.length).toBeGreaterThan(0);
  });

  it('rejects client-supplied pricing or unknown fields via strict Zod validation', async () => {
    const response = await request(app)
      .post('/api/cost-engine/analyze')
      .send({
        workloads: [
          {
            ...validWorkload,
            inputUsdPerMillionTokens: 0.01,
          },
        ],
      });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 422 UNSUPPORTED_MODEL_PRICING when workload references an unverified model', async () => {
    const response = await request(app)
      .post('/api/cost-engine/analyze')
      .send({
        workloads: [
          {
            ...validWorkload,
            provider: 'other_self_hosted',
            modelName: 'custom-llama-server',
          },
        ],
      });

    expect(response.status).toBe(422);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('UNSUPPORTED_MODEL_PRICING');
  });

  it('rejects non-JSON Content-Type with 415 UNSUPPORTED_MEDIA_TYPE', async () => {
    const response = await request(app)
      .post('/api/cost-engine/analyze')
      .set('Content-Type', 'text/plain')
      .send('workloads=[]');

    expect(response.status).toBe(415);
    expect(response.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');
  });
});
