import type { PricingWindowMode } from '../pricing/pricing.types';
import type {
  LatencyRequirement,
  LlmProvider,
  QualityRequirement,
  TaskType,
} from '../workload/workload.schema';

export type OptimizationLeverId =
  | 'model_downgrade'
  | 'model_routing'
  | 'prompt_caching'
  | 'batch_processing'
  | 'committed_capacity';

export type OptimizationLeverStatus = 'applied' | 'skipped' | 'unavailable';

export interface CostEngineWorkloadInput {
  id?: string;
  name: string;
  taskType: TaskType;
  provider: LlmProvider;
  modelName: string;
  monthlyRequests: number;
  averageInputTokens: number;
  averageOutputTokens: number;
  cacheableInputPercentage: number;
  batchEligible: boolean;
  qualityRequirement: QualityRequirement;
  latencyRequirement: LatencyRequirement;
  notes?: string;
}

export interface RoutingRuleInput {
  enabled: boolean;
  lightweightTrafficPercentage: number;
  targetModel?: {
    provider: LlmProvider;
    modelId: string;
  };
}

export interface OptimizationSettingsInput {
  enableModelDowngrade: boolean;
  enablePromptCaching: boolean;
  enableBatchProcessing: boolean;
  enableModelRouting: boolean;
  enableCommittedCapacity: boolean;
  pricingWindow?: PricingWindowMode;
  routingRule?: RoutingRuleInput;
}

export interface OptimizationStepResult {
  lever: OptimizationLeverId;
  label: string;
  status: OptimizationLeverStatus;
  costBeforeUsd: number;
  costAfterUsd: number;
  incrementalSavingsUsd: number;
  reason: string;
  assumptions: string[];
}

export interface RoutingAllocationSummary {
  primaryModel: {
    provider: LlmProvider;
    modelId: string;
    requests: number;
    percentage: number;
  };
  routedModel: {
    provider: LlmProvider;
    modelId: string;
    requests: number;
    percentage: number;
  };
}

export type RecommendationCategory = 'compatible' | 'conditional';

export interface AlternativeModelRecommendation {
  provider: LlmProvider;
  modelId: string;
  displayName: string;
  inputUsdPerMillionTokens: number;
  outputUsdPerMillionTokens: number;
  estimatedMonthlyCostUsd: number;
  estimatedMonthlySavingsUsd: number;
  savingsPercentage: number;
  qualitySuitability: 'verified_compatible' | 'uncertain_needs_eval';
  recommendationCategory: RecommendationCategory;
  compatibility: {
    qualitySupported: boolean;
    latencySupported: boolean;
    contextWindowSupported: boolean;
    outputLimitSupported: boolean;
    isEstimateOnly: true;
  };
  suitabilityNote: string;
  tradeoffs: string[];
  sourceUrl: string;
  lastVerifiedDate: string;
}

export interface IncompatibleModelAlternative {
  provider: LlmProvider;
  modelId: string;
  displayName: string;
  status: 'active' | 'deprecated';
  compatibility: {
    qualitySupported: boolean;
    latencySupported: boolean;
    contextWindowSupported: boolean;
    outputLimitSupported: boolean;
    activeModel: boolean;
  };
  reasons: string[];
}

export interface WorkloadConditionalEvaluation {
  bestCandidate: AlternativeModelRecommendation | null;
  potentialAdditionalMonthlySavingsUsd: number;
  potentialAdditionalAnnualSavingsUsd: number;
  potentialOptimizedMonthlyCostWithEvalUsd: number;
  requiresEvaluation: boolean;
  note: string;
}

export interface WorkloadCostAnalysisResult {
  workloadId?: string;
  workloadName: string;
  taskType: TaskType;
  currentModel: {
    provider: LlmProvider;
    modelId: string;
    displayName: string;
    inputUsdPerMillionTokens: number;
    outputUsdPerMillionTokens: number;
    sourceUrl: string;
    lastVerifiedDate: string;
  };
  usageSummary: {
    monthlyRequests: number;
    monthlyInputTokens: number;
    monthlyOutputTokens: number;
  };
  baselineMonthlyCostUsd: number;
  baselineInputCostUsd: number;
  baselineOutputCostUsd: number;
  optimizedMonthlyCostUsd: number;
  monthlySavingsUsd: number;
  annualSavingsUsd: number;
  savingsPercentage: number;
  optimizationSteps: OptimizationStepResult[];
  appliedLevers: OptimizationLeverId[];
  skippedLevers: Array<{
    lever: OptimizationLeverId;
    status: 'skipped' | 'unavailable';
    reason: string;
  }>;
  routingAllocation?: RoutingAllocationSummary;
  alternatives: AlternativeModelRecommendation[];
  alternativeGroups: {
    compatible: AlternativeModelRecommendation[];
    conditional: AlternativeModelRecommendation[];
    incompatible: IncompatibleModelAlternative[];
  };
  conditionalEvaluation: WorkloadConditionalEvaluation;
}

export interface CostAnalysisSummary {
  currency: 'USD';
  pricingBasis: 'official_verified_registry';
  suitabilityDisclaimer: string;
  calculationSequence: OptimizationLeverId[];
  doubleCountingGuards: string[];
  totals: {
    workloadCount: number;
    baselineMonthlyCostUsd: number;
    optimizedMonthlyCostUsd: number;
    monthlySavingsUsd: number;
    annualSavingsUsd: number;
    savingsPercentage: number;
    potentialAdditionalMonthlySavingsUsd: number;
    potentialAdditionalAnnualSavingsUsd: number;
    potentialCombinedMonthlyCostUsd: number;
    potentialCombinedSavingsPercentage: number;
  };
  workloads: WorkloadCostAnalysisResult[];
}
