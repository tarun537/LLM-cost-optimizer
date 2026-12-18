import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { getIntakeModelPricing } from '../src/modules/ai-intake/aiModelPricing';
import { PRICING_REGISTRY } from '../src/modules/pricing/pricing.registry';
import {
  findPricingModel,
  listPricingModels,
  resolveEffectiveRates,
} from '../src/modules/pricing/pricing.service';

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

  it('uses verified Anthropic Claude Sonnet 5.5 cached-read pricing ($0.10/1M)', () => {
    const sonnet = findPricingModel('anthropic', 'claude-sonnet-5-5').model!;
    expect(sonnet).toBeTruthy();
    expect(sonnet.inputUsdPerMillionTokens).toBe(2.0);
    expect(sonnet.outputUsdPerMillionTokens).toBe(10.0);
    expect(sonnet.caching?.cachedInputUsdPerMillionTokens).toBe(0.1);
  });

  it('models DeepSeek deepseek-flash peak and off-peak UTC rates explicitly', () => {
    const deepseek = findPricingModel('deepseek', 'deepseek-flash').model!;
    expect(deepseek).toBeTruthy();
    expect(deepseek.timeOfDayPricing).toBeDefined();
    expect(deepseek.timeOfDayPricing?.defaultWindow).toBe('peak');

    const peakRates = resolveEffectiveRates(deepseek, 1000, 'peak');
    expect(peakRates.inputUsdPerMillionTokens).toBe(0.3);
    expect(peakRates.outputUsdPerMillionTokens).toBe(1.2);
    expect(peakRates.cachedInputUsdPerMillionTokens).toBe(0.006);
    expect(peakRates.timeOfDayApplied).toBe('peak');

    const offPeakRates = resolveEffectiveRates(deepseek, 1000, 'off_peak');
    expect(offPeakRates.inputUsdPerMillionTokens).toBe(0.15);
    expect(offPeakRates.outputUsdPerMillionTokens).toBe(0.6);
    expect(offPeakRates.cachedInputUsdPerMillionTokens).toBe(0.003);
    expect(offPeakRates.timeOfDayApplied).toBe('off_peak');
  });

  it('marks deprecated OpenAI GPT-4o/4.1 models as baseline-only and excludes them from active listings', async () => {
    const deprecatedIds = ['gpt-4o', 'gpt-4o-mini', 'gpt-4.1', 'gpt-4.1-mini'];

    for (const id of deprecatedIds) {
      const lookup = findPricingModel('openai', id);
      expect(lookup.supported).toBe(true);
      expect(lookup.model?.status).toBe('deprecated');
      expect(lookup.model?.deprecationNotice).toMatch(/2027-01-14/);
    }

    const activeOpenAiRes = await request(app).get('/api/pricing?provider=openai');
    expect(activeOpenAiRes.status).toBe(200);
    expect(activeOpenAiRes.body.data.count).toBe(0);

    const baselineOpenAiRes = await request(app).get(
      '/api/pricing?provider=openai&includeDeprecated=true',
    );
    expect(baselineOpenAiRes.status).toBe(200);
    expect(baselineOpenAiRes.body.data.count).toBe(4);
  });

  it('maintains Mistral Large 4 and Small 4 canonical model IDs alongside -latest aliases', async () => {
    const largeDirect = findPricingModel('mistral', 'mistral-large-4').model!;
    const largeAlias = findPricingModel('mistral', 'mistral-large-latest').model!;
    expect(largeDirect.modelId).toBe('mistral-large-4');
    expect(largeDirect.displayName).toBe('Mistral Large 4');
    expect(largeAlias).toEqual(largeDirect);

    const smallDirect = findPricingModel('mistral', 'mistral-small-2603').model!;
    const smallAliasLatest = findPricingModel('mistral', 'mistral-small-latest').model!;
    const smallAliasDated = findPricingModel('mistral', 'mistral-small-4-0-26-03').model!;
    expect(smallDirect.modelId).toBe('mistral-small-2603');
    expect(smallDirect.displayName).toBe('Mistral Small 4');
    expect(smallAliasLatest).toEqual(smallDirect);
    expect(smallAliasDated).toEqual(smallDirect);

    const mistralRes = await request(app).get('/api/pricing?provider=mistral');
    expect(mistralRes.status).toBe(200);
    const ids = mistralRes.body.data.models.map((m: { modelId: string }) => m.modelId);
    expect(ids).toEqual(['mistral-large-4', 'mistral-small-2603']);
  });
});
