import { AppError } from '../../utils/appError';
import { PRICING_REGISTRY } from '../pricing/pricing.registry';
import { findPricingModel, resolveEffectiveRates } from '../pricing/pricing.service';
import type { PricingModelEntry } from '../pricing/pricing.types';
import {
  calculateBaselineCost,
  calculateSavingsPercentage,
  picoToUsd,
} from './costEngine.calculator';
import {
  CALCULATION_SEQUENCE,
  DOUBLE_COUNTING_GUARDS,
  SUITABILITY_DISCLAIMER,
  runOptimizationPipeline,
} from './costEngine.optimizations';
import type {
  CostAnalysisSummary,
  CostEngineWorkloadInput,
  OptimizationSettingsInput,
  WorkloadCostAnalysisResult,
} from './costEngine.types';

const DEFAULT_OPTIMIZATION_SETTINGS: OptimizationSettingsInput = {
  enableModelDowngrade: true,
  enablePromptCaching: true,
  enableBatchProcessing: true,
  enableModelRouting: true,
  enableCommittedCapacity: true,
  pricingWindow: 'peak',
};

export function analyzeWorkloadsCost(params: {
  workloads: CostEngineWorkloadInput[];
  optimizationSettings?: OptimizationSettingsInput;
  registry?: readonly PricingModelEntry[];
}): CostAnalysisSummary {
  const registry = params.registry ?? PRICING_REGISTRY;
  const settings = params.optimizationSettings ?? DEFAULT_OPTIMIZATION_SETTINGS;
  const pricingWindow = settings.pricingWindow ?? 'peak';

  let totalBaselinePico = 0n;
  let totalOptimizedPico = 0n;
  let totalPotentialAdditionalSavingsPico = 0n;
  const workloadResults: WorkloadCostAnalysisResult[] = [];

  for (const workload of params.workloads) {
    const lookup = findPricingModel(workload.provider, workload.modelName, registry);
    if (!lookup.supported || !lookup.model) {
      throw new AppError(
        lookup.reason ?? `Unsupported model pricing for ${workload.provider}:${workload.modelName}`,
        422,
        'UNSUPPORTED_MODEL_PRICING',
        {
          workloadName: workload.name,
          provider: workload.provider,
          modelName: workload.modelName,
        },
      );
    }

    const currentModel = lookup.model;
    const baseline = calculateBaselineCost(workload, currentModel, pricingWindow);
    const effectiveRates = resolveEffectiveRates(
      currentModel,
      workload.averageInputTokens,
      pricingWindow,
    );
    const pipeline = runOptimizationPipeline({
      workload,
      currentModel,
      settings,
      registry,
    });

    const savingsPico =
      pipeline.baselineCostPico > pipeline.optimizedCostPico
        ? pipeline.baselineCostPico - pipeline.optimizedCostPico
        : 0n;
    const annualSavingsPico = savingsPico * 12n;

    totalBaselinePico += pipeline.baselineCostPico;
    totalOptimizedPico += pipeline.optimizedCostPico;
    totalPotentialAdditionalSavingsPico += pipeline.additionalConditionalSavingsPico;

    const appliedLevers = pipeline.steps.filter((s) => s.status === 'applied').map((s) => s.lever);

    const skippedLevers = pipeline.steps
      .filter((s): s is typeof s & { status: 'skipped' | 'unavailable' } => s.status !== 'applied')
      .map((s) => ({
        lever: s.lever,
        status: s.status,
        reason: s.reason,
      }));

    workloadResults.push({
      workloadId: workload.id,
      workloadName: workload.name,
      taskType: workload.taskType,
      currentModel: {
        provider: currentModel.provider,
        modelId: currentModel.modelId,
        displayName: currentModel.displayName,
        inputUsdPerMillionTokens: effectiveRates.inputUsdPerMillionTokens,
        outputUsdPerMillionTokens: effectiveRates.outputUsdPerMillionTokens,
        sourceUrl: currentModel.sourceUrl,
        lastVerifiedDate: currentModel.lastVerifiedDate,
      },
      usageSummary: {
        monthlyRequests: workload.monthlyRequests,
        monthlyInputTokens: baseline.monthlyInputTokens,
        monthlyOutputTokens: baseline.monthlyOutputTokens,
      },
      baselineMonthlyCostUsd: picoToUsd(pipeline.baselineCostPico),
      baselineInputCostUsd: picoToUsd(baseline.inputCostPico),
      baselineOutputCostUsd: picoToUsd(baseline.outputCostPico),
      optimizedMonthlyCostUsd: picoToUsd(pipeline.optimizedCostPico),
      monthlySavingsUsd: picoToUsd(savingsPico),
      annualSavingsUsd: picoToUsd(annualSavingsPico),
      savingsPercentage: calculateSavingsPercentage(pipeline.baselineCostPico, savingsPico),
      optimizationSteps: pipeline.steps,
      appliedLevers,
      skippedLevers,
      ...(pipeline.routingAllocation ? { routingAllocation: pipeline.routingAllocation } : {}),
      alternatives: pipeline.alternatives,
      alternativeGroups: pipeline.alternativeGroups,
      conditionalEvaluation: pipeline.conditionalEvaluation,
    });
  }

  const totalSavingsPico =
    totalBaselinePico > totalOptimizedPico ? totalBaselinePico - totalOptimizedPico : 0n;
  const totalPotentialCombinedOptimizedPico =
    totalOptimizedPico > totalPotentialAdditionalSavingsPico
      ? totalOptimizedPico - totalPotentialAdditionalSavingsPico
      : 0n;
  const totalPotentialCombinedSavingsPico =
    totalBaselinePico > totalPotentialCombinedOptimizedPico
      ? totalBaselinePico - totalPotentialCombinedOptimizedPico
      : 0n;

  return {
    currency: 'USD',
    pricingBasis: 'official_verified_registry',
    suitabilityDisclaimer: SUITABILITY_DISCLAIMER,
    calculationSequence: CALCULATION_SEQUENCE,
    doubleCountingGuards: DOUBLE_COUNTING_GUARDS,
    totals: {
      workloadCount: workloadResults.length,
      baselineMonthlyCostUsd: picoToUsd(totalBaselinePico),
      optimizedMonthlyCostUsd: picoToUsd(totalOptimizedPico),
      monthlySavingsUsd: picoToUsd(totalSavingsPico),
      annualSavingsUsd: picoToUsd(totalSavingsPico * 12n),
      savingsPercentage: calculateSavingsPercentage(totalBaselinePico, totalSavingsPico),
      potentialAdditionalMonthlySavingsUsd: picoToUsd(totalPotentialAdditionalSavingsPico),
      potentialAdditionalAnnualSavingsUsd: picoToUsd(totalPotentialAdditionalSavingsPico * 12n),
      potentialCombinedMonthlyCostUsd: picoToUsd(totalPotentialCombinedOptimizedPico),
      potentialCombinedSavingsPercentage: calculateSavingsPercentage(
        totalBaselinePico,
        totalPotentialCombinedSavingsPico,
      ),
    },
    workloads: workloadResults,
  };
}
