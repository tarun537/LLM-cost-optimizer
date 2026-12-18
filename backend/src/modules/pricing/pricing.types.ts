import type {
  LatencyRequirement,
  LlmProvider,
  QualityRequirement,
  TaskType,
} from '../workload/workload.schema';

export type ModelCapabilityTier = 'frontier' | 'balanced' | 'fast';
export type ModelAvailabilityStatus = 'active' | 'deprecated';

export interface CachingPricingSpec {
  cachedInputUsdPerMillionTokens: number;
  minimumCacheableTokens: number;
  storageUsdPerMillionTokensPerHour?: number;
  notes: string;
}

export interface BatchPricingSpec {
  inputUsdPerMillionTokens: number;
  outputUsdPerMillionTokens: number;
  latencyExpectation: string;
  notes: string;
}

export interface LongContextTierSpec {
  thresholdInputTokens: number;
  inputUsdPerMillionTokens: number;
  outputUsdPerMillionTokens: number;
  cachedInputUsdPerMillionTokens?: number;
  notes: string;
}

/**
 * Optional verified committed-capacity / provisioned-throughput pricing terms.
 * Only populated when official documentation provides complete deterministic unit terms.
 */
export interface CommittedCapacitySpec {
  name: string;
  monthlyCommitmentUsd: number;
  includedTotalTokensPerMonth: number;
  overageInputUsdPerMillionTokens: number;
  overageOutputUsdPerMillionTokens: number;
  minimumDurationDays: number;
  regionCondition: string;
  notes: string;
}

export interface PricingModelEntry {
  provider: LlmProvider;
  modelId: string;
  displayName: string;
  tier: ModelCapabilityTier;
  status: ModelAvailabilityStatus;
  inputUsdPerMillionTokens: number;
  outputUsdPerMillionTokens: number;
  caching: CachingPricingSpec | null;
  batch: BatchPricingSpec | null;
  longContextTier?: LongContextTierSpec;
  committedCapacity: CommittedCapacitySpec | null;
  contextWindow: number | null;
  maxOutputTokens: number | null;
  supportedQualityTiers: QualityRequirement[];
  supportedLatencyTiers: LatencyRequirement[];
  recommendedTasks: TaskType[];
  sourceUrl: string;
  lastVerifiedDate: string;
  pricingNotes: string;
}

export interface PricingLookupResult {
  supported: boolean;
  model: PricingModelEntry | null;
  reason?: string;
}
