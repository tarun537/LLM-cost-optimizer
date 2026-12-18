import { resolveEffectiveRates } from '../pricing/pricing.service';
import type { PricingModelEntry, PricingWindowMode } from '../pricing/pricing.types';
import type { CostEngineWorkloadInput } from './costEngine.types';

const MICRO_USD_SCALE = 1_000_000;
const PICO_PER_USD = 1_000_000_000_000;

/**
 * Exact token cost in pico-dollars (1 USD = 10^12 pico-dollars).
 * Multiplying integer token count by integer micro-dollars-per-million
 * yields exact pico-dollars without intermediate floating-point division.
 */
export function tokenCostPicoUsd(tokens: number, usdPerMillionTokens: number): bigint {
  if (tokens <= 0 || usdPerMillionTokens <= 0) {
    return 0n;
  }
  const rateMicroPerMillion = BigInt(Math.round(usdPerMillionTokens * MICRO_USD_SCALE));
  return BigInt(Math.trunc(tokens)) * rateMicroPerMillion;
}

export function usdToPicoUsd(usd: number): bigint {
  if (usd <= 0) {
    return 0n;
  }
  return BigInt(Math.round(usd * PICO_PER_USD));
}

export function picoToUsd(pico: bigint, decimals = 4): number {
  const safePico = pico < 0n ? 0n : pico;
  return Number((Number(safePico) / PICO_PER_USD).toFixed(decimals));
}

export function calculateSavingsPercentage(baselinePico: bigint, savingsPico: bigint): number {
  if (baselinePico <= 0n || savingsPico <= 0n) {
    return 0;
  }
  const clampedSavings = savingsPico > baselinePico ? baselinePico : savingsPico;
  return Number(((Number(clampedSavings) / Number(baselinePico)) * 100).toFixed(2));
}

export interface BaselineCostBreakdown {
  monthlyInputTokens: number;
  monthlyOutputTokens: number;
  inputCostPico: bigint;
  outputCostPico: bigint;
  totalCostPico: bigint;
  effectiveInputRate: number;
  effectiveOutputRate: number;
  longContextTierApplied: boolean;
}

export function calculateBaselineCost(
  workload: CostEngineWorkloadInput,
  model: PricingModelEntry,
  pricingWindow: PricingWindowMode = 'peak',
): BaselineCostBreakdown {
  const monthlyInputTokens = workload.monthlyRequests * workload.averageInputTokens;
  const monthlyOutputTokens = workload.monthlyRequests * workload.averageOutputTokens;
  const rates = resolveEffectiveRates(model, workload.averageInputTokens, pricingWindow);

  const inputCostPico = tokenCostPicoUsd(monthlyInputTokens, rates.inputUsdPerMillionTokens);
  const outputCostPico = tokenCostPicoUsd(monthlyOutputTokens, rates.outputUsdPerMillionTokens);

  return {
    monthlyInputTokens,
    monthlyOutputTokens,
    inputCostPico,
    outputCostPico,
    totalCostPico: inputCostPico + outputCostPico,
    effectiveInputRate: rates.inputUsdPerMillionTokens,
    effectiveOutputRate: rates.outputUsdPerMillionTokens,
    longContextTierApplied: rates.longContextTierApplied,
  };
}

export function calculateModelSegmentCostPico(params: {
  requests: number;
  averageInputTokens: number;
  averageOutputTokens: number;
  model: PricingModelEntry;
  useCaching?: boolean;
  cacheableInputPercentage?: number;
  useBatch?: boolean;
  pricingWindow?: PricingWindowMode;
}): {
  totalCostPico: bigint;
  cachedTokens: number;
  uncachedInputTokens: number;
  outputTokens: number;
} {
  const inputTokens = params.requests * params.averageInputTokens;
  const outputTokens = params.requests * params.averageOutputTokens;

  if (params.requests <= 0) {
    return {
      totalCostPico: 0n,
      cachedTokens: 0,
      uncachedInputTokens: 0,
      outputTokens: 0,
    };
  }

  if (params.useBatch && params.model.batch) {
    const batchIn = tokenCostPicoUsd(inputTokens, params.model.batch.inputUsdPerMillionTokens);
    const batchOut = tokenCostPicoUsd(outputTokens, params.model.batch.outputUsdPerMillionTokens);
    return {
      totalCostPico: batchIn + batchOut,
      cachedTokens: 0,
      uncachedInputTokens: inputTokens,
      outputTokens,
    };
  }

  const rates = resolveEffectiveRates(
    params.model,
    params.averageInputTokens,
    params.pricingWindow ?? 'peak',
  );
  const cachePct = params.useCaching ? (params.cacheableInputPercentage ?? 0) : 0;
  const avgCacheablePerReq = Math.floor((params.averageInputTokens * cachePct) / 100);

  const canCache =
    params.useCaching &&
    params.model.caching !== null &&
    rates.cachedInputUsdPerMillionTokens !== null &&
    cachePct > 0 &&
    avgCacheablePerReq >= params.model.caching.minimumCacheableTokens;

  if (canCache && rates.cachedInputUsdPerMillionTokens !== null) {
    const cachedTokens = params.requests * avgCacheablePerReq;
    const uncachedInputTokens = inputTokens - cachedTokens;
    const cachedCost = tokenCostPicoUsd(cachedTokens, rates.cachedInputUsdPerMillionTokens);
    const uncachedCost = tokenCostPicoUsd(uncachedInputTokens, rates.inputUsdPerMillionTokens);
    const outputCost = tokenCostPicoUsd(outputTokens, rates.outputUsdPerMillionTokens);

    return {
      totalCostPico: cachedCost + uncachedCost + outputCost,
      cachedTokens,
      uncachedInputTokens,
      outputTokens,
    };
  }

  const stdIn = tokenCostPicoUsd(inputTokens, rates.inputUsdPerMillionTokens);
  const stdOut = tokenCostPicoUsd(outputTokens, rates.outputUsdPerMillionTokens);
  return {
    totalCostPico: stdIn + stdOut,
    cachedTokens: 0,
    uncachedInputTokens: inputTokens,
    outputTokens,
  };
}
