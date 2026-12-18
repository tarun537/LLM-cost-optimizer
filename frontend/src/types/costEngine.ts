import type { LlmProvider } from '@/types/workload';

export type OptimizationLeverId =
  | 'model_downgrade'
  | 'model_routing'
  | 'prompt_caching'
  | 'batch_processing'
  | 'committed_capacity';

export type OptimizationLeverStatus = 'applied' | 'skipped' | 'unavailable';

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
  compatibility: {
    qualitySupported: boolean;
    latencySupported: boolean;
    contextWindowSupported: boolean;
  };
  tradeoffs: string[];
  sourceUrl: string;
  lastVerifiedDate: string;
}

export interface WorkloadCostAnalysisResult {
  workloadId?: string;
  workloadName: string;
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
  alternatives: AlternativeModelRecommendation[];
}

export interface CostAnalysisSummary {
  currency: 'USD';
  pricingBasis: 'official_verified_registry';
  calculationSequence: OptimizationLeverId[];
  doubleCountingGuards: string[];
  totals: {
    workloadCount: number;
    baselineMonthlyCostUsd: number;
    optimizedMonthlyCostUsd: number;
    monthlySavingsUsd: number;
    annualSavingsUsd: number;
    savingsPercentage: number;
  };
  workloads: WorkloadCostAnalysisResult[];
}

export interface AnalyzeCostSuccessResponse {
  success: true;
  data: CostAnalysisSummary;
  timestamp: string;
}
