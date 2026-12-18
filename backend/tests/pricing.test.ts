import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { getIntakeModelPricing } from '../src/modules/ai-intake/aiModelPricing';
import { PRICING_REGISTRY } from '../src/modules/pricing/pricing.registry';
import { findPricingModel, listPricingModels } from '../src/modules/pricing/pricing.service';

describe('Pricing registry & API', () => {
  const app = createApp();

  it('finds verified models and maps gemini alias consistently with Phase 4 intake pricing', () => {
    const googleLookup = findPricingModel('google', 'gemini-3.5-flash-lite');
    const intakePricing = getIntakeModelPricing('gemini', 'gemini-3.5-flash-lite');

    expect(googleLookup.supported).toBe(true);
    expect(googleLookup.model).not.toBeNull();
    expect(intakePricing).not.toBeNull();
    expect(intakePricing?.inputUsdPerMillionTokens).toBe(
      googleLookup.model?.inputUsdPerMillionTokens,
    );
    expect(intakePricing?.outputUsdPerMillionTokens).toBe(
      googleLookup.model?.outputUsdPerMillionTokens,
    );
  });

  it('marks unknown and self-hosted models as unsupported without silent substitution', () => {
    const unknown = findPricingModel('openai', 'gpt-nonexistent-99');
    const selfHosted = findPricingModel('other_self_hosted', 'llama-3-70b-local');

    expect(unknown.supported).toBe(false);
    expect(unknown.model).toBeNull();
    expect(unknown.reason).toMatch(/never silently substituted/i);

    expect(selfHosted.supported).toBe(false);
    expect(selfHosted.model).toBeNull();
  });

  it('GET /api/pricing returns verified active models and supports provider filtering', async () => {
    const allRes = await request(app).get('/api/pricing');
    expect(allRes.status).toBe(200);
    expect(allRes.body.success).toBe(true);
    expect(allRes.body.data.count).toBe(listPricingModels().length);

    const googleRes = await request(app).get('/api/pricing?provider=google');
    expect(googleRes.status).toBe(200);
    expect(googleRes.body.data.models.length).toBeGreaterThanOrEqual(2);
    expect(
      googleRes.body.data.models.every((m: { provider: string }) => m.provider === 'google'),
    ).toBe(true);

    // Ensure registry entries carry official source URLs and verified dates.
    for (const entry of PRICING_REGISTRY) {
      expect(entry.sourceUrl).toMatch(/^https:\/\//);
      expect(entry.lastVerifiedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
});
