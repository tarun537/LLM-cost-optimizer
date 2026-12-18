import { findPricingModel } from '../pricing/pricing.service';

/**
 * Unified pricing lookup for backend AI-intake $5/day UTC budget accounting.
 * Delegates directly to the authoritative Phase 5 pricing registry so Phase 4
 * budget enforcement and Phase 5 cost calculations never drift out of sync.
 */
export interface IntakeModelPricing {
  provider: 'gemini' | 'openai';
  model: string;
  inputUsdPerMillionTokens: number;
  outputUsdPerMillionTokens: number;
}

export function getIntakeModelPricing(provider: string, model: string): IntakeModelPricing | null {
  const normalizedProvider = provider.trim().toLowerCase();
  if (normalizedProvider !== 'gemini' && normalizedProvider !== 'openai') {
    return null;
  }

  const lookup = findPricingModel(normalizedProvider, model);
  if (!lookup.supported || !lookup.model) {
    return null;
  }

  return {
    provider: normalizedProvider,
    model: lookup.model.modelId,
    inputUsdPerMillionTokens: lookup.model.inputUsdPerMillionTokens,
    outputUsdPerMillionTokens: lookup.model.outputUsdPerMillionTokens,
  };
}

export function calculateTokenCostUsd(
  pricing: IntakeModelPricing,
  inputTokens: number,
  outputTokens: number,
): number {
  const safeInput = Math.max(0, inputTokens);
  const safeOutput = Math.max(0, outputTokens);
  const inputCost = (safeInput / 1_000_000) * pricing.inputUsdPerMillionTokens;
  const outputCost = (safeOutput / 1_000_000) * pricing.outputUsdPerMillionTokens;
  return Number((inputCost + outputCost).toFixed(6));
}

export function calculateWorstCaseRequestCostUsd(
  pricing: IntakeModelPricing,
  maxInputTokens: number,
  maxOutputTokens: number,
): number {
  return calculateTokenCostUsd(pricing, maxInputTokens, maxOutputTokens);
}
