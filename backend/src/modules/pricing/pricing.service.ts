import type { LlmProvider } from '../workload/workload.schema';
import { PRICING_REGISTRY } from './pricing.registry';
import type { PricingLookupResult, PricingModelEntry, PricingWindowMode } from './pricing.types';

function normalizeProvider(provider: string): LlmProvider | string {
  const lower = provider.trim().toLowerCase();
  if (lower === 'gemini') {
    return 'google';
  }
  return lower;
}

export function listPricingModels(options?: {
  provider?: LlmProvider;
  includeDeprecated?: boolean;
  registry?: readonly PricingModelEntry[];
}): PricingModelEntry[] {
  const source = options?.registry ?? PRICING_REGISTRY;
  return source.filter((entry) => {
    if (options?.provider && entry.provider !== options.provider) {
      return false;
    }
    if (!options?.includeDeprecated && entry.status === 'deprecated') {
      return false;
    }
    return true;
  });
}

export function findPricingModel(
  provider: string,
  modelId: string,
  registry: readonly PricingModelEntry[] = PRICING_REGISTRY,
): PricingLookupResult {
  const normalizedProvider = normalizeProvider(provider);
  const normalizedModelId = modelId.trim().toLowerCase();

  if (normalizedProvider === 'other_self_hosted') {
    return {
      supported: false,
      model: null,
      reason: `Self-hosted or custom provider model "${modelId}" does not have verified public pricing in the backend registry.`,
    };
  }

  const found = registry.find(
    (entry) =>
      entry.provider === normalizedProvider &&
      (entry.modelId.toLowerCase() === normalizedModelId ||
        (entry.aliases?.some((alias) => alias.toLowerCase() === normalizedModelId) ?? false)),
  );

  if (!found) {
    return {
      supported: false,
      model: null,
      reason: `No verified pricing found for ${provider}:${modelId}. Unsupported models are never silently substituted.`,
    };
  }

  return {
    supported: true,
    model: found,
  };
}

/**
 * Resolves effective standard input/output/cached rates for a workload's average input size
 * and selected UTC time-of-day window (e.g. >100k tiers or DeepSeek Peak vs Off-Peak rates).
 */
export function resolveEffectiveRates(
  entry: PricingModelEntry,
  averageInputTokens: number,
  pricingWindow: PricingWindowMode = 'peak',
): {
  inputUsdPerMillionTokens: number;
  outputUsdPerMillionTokens: number;
  cachedInputUsdPerMillionTokens: number | null;
  longContextTierApplied: boolean;
  timeOfDayApplied: PricingWindowMode | null;
} {
  if (entry.timeOfDayPricing) {
    const windowRates =
      pricingWindow === 'off_peak' ? entry.timeOfDayPricing.offPeak : entry.timeOfDayPricing.peak;
    return {
      inputUsdPerMillionTokens: windowRates.inputUsdPerMillionTokens,
      outputUsdPerMillionTokens: windowRates.outputUsdPerMillionTokens,
      cachedInputUsdPerMillionTokens:
        windowRates.cachedInputUsdPerMillionTokens ??
        entry.caching?.cachedInputUsdPerMillionTokens ??
        null,
      longContextTierApplied: false,
      timeOfDayApplied: pricingWindow,
    };
  }

  const tier = entry.longContextTier;
  if (tier && averageInputTokens > tier.thresholdInputTokens) {
    return {
      inputUsdPerMillionTokens: tier.inputUsdPerMillionTokens,
      outputUsdPerMillionTokens: tier.outputUsdPerMillionTokens,
      cachedInputUsdPerMillionTokens:
        tier.cachedInputUsdPerMillionTokens ??
        entry.caching?.cachedInputUsdPerMillionTokens ??
        null,
      longContextTierApplied: true,
      timeOfDayApplied: null,
    };
  }

  return {
    inputUsdPerMillionTokens: entry.inputUsdPerMillionTokens,
    outputUsdPerMillionTokens: entry.outputUsdPerMillionTokens,
    cachedInputUsdPerMillionTokens: entry.caching?.cachedInputUsdPerMillionTokens ?? null,
    longContextTierApplied: false,
    timeOfDayApplied: null,
  };
}
