import { findPricingModel, resolveEffectiveRates } from '../pricing/pricing.service';
import type {
  CommittedCapacitySpec,
  PricingModelEntry,
  PricingWindowMode,
} from '../pricing/pricing.types';
import { AppError } from '../../utils/appError';
import {
  calculateBaselineCost,
  calculateModelSegmentCostPico,
  calculateSavingsPercentage,
  picoToUsd,
  tokenCostPicoUsd,
  usdToPicoUsd,
} from './costEngine.calculator';
import type {
  AlternativeModelRecommendation,
  CostEngineWorkloadInput,
  IncompatibleModelAlternative,
  OptimizationLeverId,
  OptimizationSettingsInput,
  OptimizationStepResult,
  RoutingAllocationSummary,
  WorkloadConditionalEvaluation,
} from './costEngine.types';

export const SUITABILITY_DISCLAIMER =
  'Model quality and latency compatibility classifications are deterministic estimates derived from capability tiers and stated requirements—not empirical guarantees. Cross-provider and cross-tier alternatives require evaluation before applying savings.';

export const CALCULATION_SEQUENCE: OptimizationLeverId[] = [
  'model_downgrade',
  'model_routing',
  'prompt_caching',
  'batch_processing',
  'committed_capacity',
];

export const DOUBLE_COUNTING_GUARDS: string[] = [
  'Only verified same-provider, same-or-higher capability tier alternatives contribute to primary validated savings; cross-provider or lower-tier conditional alternatives are excluded from primary optimized spend.',
  'Potential additional savings from conditional alternatives are evaluated relative to post-optimization compatible spend so primary and conditional savings never overlap or double-count.',
  'Model downgrade and model routing operate on mutually exclusive request partitions totaling 100%.',
  'Prompt caching is applied strictly to the cacheable input token slice above the provider minimum cacheable token threshold.',
  'Batch processing replaces real-time standard/cached rates on eligible segments only when strictly cheaper than prompt caching—never stacked onto cached tokens.',
  'Committed capacity compares total fixed commitment plus overage against post-optimization on-demand cost and is marked unavailable when official commitment pricing is missing.',
  'All intermediate arithmetic uses exact integer pico-dollars so total savings equal the sum of incremental step savings and never exceed baseline cost.',
];

interface ActiveSegment {
  requests: number;
  percentage: number;
  model: PricingModelEntry;
  useCaching: boolean;
  useBatch: boolean;
}

const TIER_RANK: Record<PricingModelEntry['tier'], number> = {
  frontier: 3,
  balanced: 2,
  fast: 1,
};

export function checkModelCompatibility(
  workload: CostEngineWorkloadInput,
  candidate: PricingModelEntry,
): {
  compatible: boolean;
  qualitySupported: boolean;
  latencySupported: boolean;
  contextWindowSupported: boolean;
  outputLimitSupported: boolean;
} {
  const totalTokensPerRequest = workload.averageInputTokens + workload.averageOutputTokens;
  const qualitySupported = candidate.supportedQualityTiers.includes(workload.qualityRequirement);
  const latencySupported = candidate.supportedLatencyTiers.includes(workload.latencyRequirement);
  const contextWindowSupported =
    candidate.contextWindow !== null && candidate.contextWindow >= totalTokensPerRequest;
  const outputLimitSupported =
    candidate.maxOutputTokens === null
      ? workload.averageOutputTokens <= 4096
      : candidate.maxOutputTokens >= workload.averageOutputTokens;

  return {
    compatible:
      candidate.status === 'active' &&
      qualitySupported &&
      latencySupported &&
      contextWindowSupported &&
      outputLimitSupported,
    qualitySupported,
    latencySupported,
    contextWindowSupported,
    outputLimitSupported,
  };
}

export function assessQualitySuitability(
  currentModel: PricingModelEntry,
  candidate: PricingModelEntry,
): { suitability: 'verified_compatible' | 'uncertain_needs_eval'; tradeoffs: string[] } {
  const tradeoffs: string[] = [];
  const tierDowngraded = TIER_RANK[candidate.tier] < TIER_RANK[currentModel.tier];
  const providerChanged = candidate.provider !== currentModel.provider;

  if (tierDowngraded) {
    tradeoffs.push(
      `Capability tier steps down from ${currentModel.tier} to ${candidate.tier}; evaluate output accuracy on representative prompts.`,
    );
  }
  if (providerChanged) {
    tradeoffs.push(
      `Cross-provider switch (${currentModel.provider} -> ${candidate.provider}); verify prompt formatting and JSON/instruction adherence.`,
    );
  }
  if (tradeoffs.length === 0) {
    tradeoffs.push(
      'Same provider and capability tier; verify latency and output parity in staging.',
    );
  }

  return {
    suitability: tierDowngraded || providerChanged ? 'uncertain_needs_eval' : 'verified_compatible',
    tradeoffs,
  };
}

interface EvaluatedCandidate {
  model: PricingModelEntry;
  estimatedCostPico: bigint;
  recommendation: AlternativeModelRecommendation;
}

function buildIncompatibilityEntry(
  workload: CostEngineWorkloadInput,
  candidate: PricingModelEntry,
  compat: ReturnType<typeof checkModelCompatibility>,
): IncompatibleModelAlternative {
  const reasons: string[] = [];
  const totalTokensPerRequest = workload.averageInputTokens + workload.averageOutputTokens;

  if (candidate.status !== 'active') {
    reasons.push(
      candidate.deprecationNotice ?? 'Deprecated model excluded from active recommendations.',
    );
  }
  if (!compat.qualitySupported) {
    reasons.push(
      `Estimated tier does not support "${workload.qualityRequirement}" quality requirement.`,
    );
  }
  if (!compat.latencySupported) {
    reasons.push(`Does not satisfy "${workload.latencyRequirement}" latency requirement estimate.`);
  }
  if (!compat.contextWindowSupported) {
    reasons.push(
      candidate.contextWindow === null
        ? 'Context window is unverified for automatic recommendation.'
        : `Context window (${candidate.contextWindow.toLocaleString()}) is smaller than required ${totalTokensPerRequest.toLocaleString()} tokens/request.`,
    );
  }
  if (!compat.outputLimitSupported) {
    reasons.push(
      candidate.maxOutputTokens === null
        ? `Requested ${workload.averageOutputTokens.toLocaleString()} output tokens exceeds conservative unverified limit (4,096).`
        : `Max output tokens (${candidate.maxOutputTokens.toLocaleString()}) is below ${workload.averageOutputTokens.toLocaleString()}.`,
    );
  }

  return {
    provider: candidate.provider,
    modelId: candidate.modelId,
    displayName: candidate.displayName,
    status: candidate.status,
    compatibility: {
      qualitySupported: compat.qualitySupported,
      latencySupported: compat.latencySupported,
      contextWindowSupported: compat.contextWindowSupported,
      outputLimitSupported: compat.outputLimitSupported,
      activeModel: candidate.status === 'active',
    },
    reasons,
  };
}

export function classifyModelAlternatives(
  workload: CostEngineWorkloadInput,
  currentModel: PricingModelEntry,
  baselineCostPico: bigint,
  registry: readonly PricingModelEntry[],
  pricingWindow: PricingWindowMode = 'peak',
): {
  compatible: EvaluatedCandidate[];
  conditional: EvaluatedCandidate[];
  incompatible: IncompatibleModelAlternative[];
} {
  const compatible: EvaluatedCandidate[] = [];
  const conditional: EvaluatedCandidate[] = [];
  const incompatible: IncompatibleModelAlternative[] = [];

  for (const candidate of registry) {
    if (
      candidate.provider === currentModel.provider &&
      candidate.modelId === currentModel.modelId
    ) {
      continue;
    }

    const compat = checkModelCompatibility(workload, candidate);
    if (!compat.compatible) {
      incompatible.push(buildIncompatibilityEntry(workload, candidate, compat));
      continue;
    }

    const seg = calculateModelSegmentCostPico({
      requests: workload.monthlyRequests,
      averageInputTokens: workload.averageInputTokens,
      averageOutputTokens: workload.averageOutputTokens,
      model: candidate,
      pricingWindow,
    });

    if (seg.totalCostPico >= baselineCostPico) {
      continue;
    }

    const savingsPico = baselineCostPico - seg.totalCostPico;
    const { suitability, tradeoffs } = assessQualitySuitability(currentModel, candidate);
    const category = suitability === 'verified_compatible' ? 'compatible' : 'conditional';
    const candidateRates = resolveEffectiveRates(
      candidate,
      workload.averageInputTokens,
      pricingWindow,
    );

    const evaluated: EvaluatedCandidate = {
      model: candidate,
      estimatedCostPico: seg.totalCostPico,
      recommendation: {
        provider: candidate.provider,
        modelId: candidate.modelId,
        displayName: candidate.displayName,
        inputUsdPerMillionTokens: candidateRates.inputUsdPerMillionTokens,
        outputUsdPerMillionTokens: candidateRates.outputUsdPerMillionTokens,
        estimatedMonthlyCostUsd: picoToUsd(seg.totalCostPico),
        estimatedMonthlySavingsUsd: picoToUsd(savingsPico),
        savingsPercentage: calculateSavingsPercentage(baselineCostPico, savingsPico),
        qualitySuitability: suitability,
        recommendationCategory: category,
        compatibility: {
          qualitySupported: compat.qualitySupported,
          latencySupported: compat.latencySupported,
          contextWindowSupported: compat.contextWindowSupported,
          outputLimitSupported: compat.outputLimitSupported,
          isEstimateOnly: true,
        },
        suitabilityNote:
          category === 'compatible'
            ? 'Estimate: same provider and capability tier satisfies stated requirements; verify parity in staging.'
            : 'Estimate only: cross-provider or lower-tier switch requires evaluation before assuming quality/latency equivalence.',
        tradeoffs,
        sourceUrl: candidate.sourceUrl,
        lastVerifiedDate: candidate.lastVerifiedDate,
      },
    };

    if (category === 'compatible') {
      compatible.push(evaluated);
    } else {
      conditional.push(evaluated);
    }
  }

  const byCostAsc = (a: EvaluatedCandidate, b: EvaluatedCandidate) => {
    if (a.estimatedCostPico < b.estimatedCostPico) return -1;
    if (a.estimatedCostPico > b.estimatedCostPico) return 1;
    return `${a.model.provider}:${a.model.modelId}`.localeCompare(
      `${b.model.provider}:${b.model.modelId}`,
    );
  };

  compatible.sort(byCostAsc);
  conditional.sort(byCostAsc);

  return { compatible, conditional, incompatible };
}

export function findAlternativeModels(
  workload: CostEngineWorkloadInput,
  currentModel: PricingModelEntry,
  baselineCostPico: bigint,
  registry: readonly PricingModelEntry[],
  pricingWindow: PricingWindowMode = 'peak',
): EvaluatedCandidate[] {
  const { compatible, conditional } = classifyModelAlternatives(
    workload,
    currentModel,
    baselineCostPico,
    registry,
    pricingWindow,
  );
  const combined = [...compatible, ...conditional].sort((a, b) => {
    if (a.estimatedCostPico < b.estimatedCostPico) return -1;
    if (a.estimatedCostPico > b.estimatedCostPico) return 1;
    return `${a.model.provider}:${a.model.modelId}`.localeCompare(
      `${b.model.provider}:${b.model.modelId}`,
    );
  });
  return combined.slice(0, 3);
}

export function evaluateCommittedCapacityCostPico(params: {
  workload: CostEngineWorkloadInput;
  spec: CommittedCapacitySpec;
}): {
  totalCostPico: bigint;
  utilizationPercent: number;
  unusedTokens: number;
  overageTokens: number;
} {
  const monthlyInput = params.workload.monthlyRequests * params.workload.averageInputTokens;
  const monthlyOutput = params.workload.monthlyRequests * params.workload.averageOutputTokens;
  const totalTokens = monthlyInput + monthlyOutput;

  const commitmentBasePico = usdToPicoUsd(params.spec.monthlyCommitmentUsd);
  const included = params.spec.includedTotalTokensPerMonth;
  const unusedTokens = Math.max(0, included - totalTokens);
  const overageTokens = Math.max(0, totalTokens - included);
  const utilizationPercent =
    included > 0 ? Number(Math.min(100, (totalTokens / included) * 100).toFixed(2)) : 0;

  let overageCostPico = 0n;
  if (overageTokens > 0 && totalTokens > 0) {
    const overageInput = Math.round((overageTokens * monthlyInput) / totalTokens);
    const overageOutput = overageTokens - overageInput;
    overageCostPico =
      tokenCostPicoUsd(overageInput, params.spec.overageInputUsdPerMillionTokens) +
      tokenCostPicoUsd(overageOutput, params.spec.overageOutputUsdPerMillionTokens);
  }

  return {
    totalCostPico: commitmentBasePico + overageCostPico,
    utilizationPercent,
    unusedTokens,
    overageTokens,
  };
}

function sumSegmentsCostPico(
  segments: ActiveSegment[],
  workload: CostEngineWorkloadInput,
  pricingWindow: PricingWindowMode,
): bigint {
  let total = 0n;
  for (const segment of segments) {
    const result = calculateModelSegmentCostPico({
      requests: segment.requests,
      averageInputTokens: workload.averageInputTokens,
      averageOutputTokens: workload.averageOutputTokens,
      model: segment.model,
      useCaching: segment.useCaching,
      cacheableInputPercentage: workload.cacheableInputPercentage,
      useBatch: segment.useBatch,
      pricingWindow,
    });
    total += result.totalCostPico;
  }
  return total;
}

export function runOptimizationPipeline(params: {
  workload: CostEngineWorkloadInput;
  currentModel: PricingModelEntry;
  settings: OptimizationSettingsInput;
  registry: readonly PricingModelEntry[];
}): {
  baselineCostPico: bigint;
  optimizedCostPico: bigint;
  additionalConditionalSavingsPico: bigint;
  steps: OptimizationStepResult[];
  routingAllocation?: RoutingAllocationSummary;
  alternatives: AlternativeModelRecommendation[];
  alternativeGroups: {
    compatible: AlternativeModelRecommendation[];
    conditional: AlternativeModelRecommendation[];
    incompatible: IncompatibleModelAlternative[];
  };
  conditionalEvaluation: WorkloadConditionalEvaluation;
} {
  const { workload, currentModel, settings, registry } = params;
  const pricingWindow: PricingWindowMode = settings.pricingWindow ?? 'peak';
  const baseline = calculateBaselineCost(workload, currentModel, pricingWindow);
  const baselineCostPico = baseline.totalCostPico;

  if (workload.monthlyRequests === 0 || baselineCostPico === 0n) {
    const zeroSteps: OptimizationStepResult[] = [
      {
        lever: 'model_downgrade',
        label: 'Model Downgrade',
        status: 'skipped',
        costBeforeUsd: 0,
        costAfterUsd: 0,
        incrementalSavingsUsd: 0,
        reason: 'Workload has zero monthly requests.',
        assumptions: [],
      },
      {
        lever: 'model_routing',
        label: 'Model Routing',
        status: 'skipped',
        costBeforeUsd: 0,
        costAfterUsd: 0,
        incrementalSavingsUsd: 0,
        reason: 'Workload has zero monthly requests.',
        assumptions: [],
      },
      {
        lever: 'prompt_caching',
        label: 'Prompt Caching',
        status: 'skipped',
        costBeforeUsd: 0,
        costAfterUsd: 0,
        incrementalSavingsUsd: 0,
        reason: 'Workload has zero monthly requests.',
        assumptions: [],
      },
      {
        lever: 'batch_processing',
        label: 'Batch Processing',
        status: 'skipped',
        costBeforeUsd: 0,
        costAfterUsd: 0,
        incrementalSavingsUsd: 0,
        reason: 'Workload has zero monthly requests.',
        assumptions: [],
      },
      {
        lever: 'committed_capacity',
        label: 'Committed Capacity',
        status: 'unavailable',
        costBeforeUsd: 0,
        costAfterUsd: 0,
        incrementalSavingsUsd: 0,
        reason: 'Workload has zero monthly requests.',
        assumptions: [],
      },
    ];

    return {
      baselineCostPico: 0n,
      optimizedCostPico: 0n,
      additionalConditionalSavingsPico: 0n,
      steps: zeroSteps,
      alternatives: [],
      alternativeGroups: {
        compatible: [],
        conditional: [],
        incompatible: [],
      },
      conditionalEvaluation: {
        bestCandidate: null,
        potentialAdditionalMonthlySavingsUsd: 0,
        potentialAdditionalAnnualSavingsUsd: 0,
        potentialOptimizedMonthlyCostWithEvalUsd: 0,
        requiresEvaluation: false,
        note: 'Workload has zero monthly requests.',
      },
    };
  }

  const classified = classifyModelAlternatives(
    workload,
    currentModel,
    baselineCostPico,
    registry,
    pricingWindow,
  );
  const compatibleRecs = classified.compatible.map((c) => c.recommendation);
  const conditionalRecs = classified.conditional.map((c) => c.recommendation);
  const alternatives = [...compatibleRecs, ...conditionalRecs]
    .sort((a, b) => a.estimatedMonthlyCostUsd - b.estimatedMonthlyCostUsd)
    .slice(0, 3);

  let segments: ActiveSegment[] = [
    {
      requests: workload.monthlyRequests,
      percentage: 100,
      model: currentModel,
      useCaching: false,
      useBatch: false,
    },
  ];

  const steps: OptimizationStepResult[] = [];
  let currentCostPico = baselineCostPico;
  let routingAllocation: RoutingAllocationSummary | undefined;

  const explicitPartialRouting =
    settings.enableModelRouting &&
    settings.routingRule?.enabled === true &&
    settings.routingRule.lightweightTrafficPercentage > 0 &&
    settings.routingRule.lightweightTrafficPercentage < 100;

  let downgradeApplied = false;

  // Step 1: Model Downgrade
  if (!settings.enableModelDowngrade) {
    steps.push({
      lever: 'model_downgrade',
      label: 'Model Downgrade',
      status: 'skipped',
      costBeforeUsd: picoToUsd(currentCostPico),
      costAfterUsd: picoToUsd(currentCostPico),
      incrementalSavingsUsd: 0,
      reason: 'Model downgrade disabled in optimization settings.',
      assumptions: [],
    });
  } else if (explicitPartialRouting) {
    steps.push({
      lever: 'model_downgrade',
      label: 'Model Downgrade',
      status: 'skipped',
      costBeforeUsd: picoToUsd(currentCostPico),
      costAfterUsd: picoToUsd(currentCostPico),
      incrementalSavingsUsd: 0,
      reason:
        'Skipped because an explicit partial model routing split is configured; avoids double-counting request switches.',
      assumptions: [],
    });
  } else if (classified.compatible.length === 0) {
    steps.push({
      lever: 'model_downgrade',
      label: 'Model Downgrade',
      status: 'skipped',
      costBeforeUsd: picoToUsd(currentCostPico),
      costAfterUsd: picoToUsd(currentCostPico),
      incrementalSavingsUsd: 0,
      reason:
        classified.conditional.length > 0
          ? `No verified same-provider/same-tier downgrade available. Conditional alternatives (e.g. ${classified.conditional[0].model.displayName}) are excluded from primary savings pending evaluation.`
          : 'No cheaper active verified model meets all quality, latency, and context window constraints.',
      assumptions:
        classified.conditional.length > 0
          ? [
              'Quality and latency compatibility are estimates, not guarantees.',
              'Conditional cross-provider or lower-tier alternatives appear separately under potential savings requiring evaluation.',
            ]
          : [],
    });
  } else {
    const bestAlt = classified.compatible[0];
    const nextSegments: ActiveSegment[] = [
      {
        requests: workload.monthlyRequests,
        percentage: 100,
        model: bestAlt.model,
        useCaching: false,
        useBatch: false,
      },
    ];
    const nextCostPico = sumSegmentsCostPico(nextSegments, workload, pricingWindow);
    const savingsPico = currentCostPico > nextCostPico ? currentCostPico - nextCostPico : 0n;

    if (savingsPico > 0n) {
      downgradeApplied = true;
      segments = nextSegments;
      steps.push({
        lever: 'model_downgrade',
        label: 'Model Downgrade',
        status: 'applied',
        costBeforeUsd: picoToUsd(currentCostPico),
        costAfterUsd: picoToUsd(nextCostPico),
        incrementalSavingsUsd: picoToUsd(savingsPico),
        reason: `Switched 100% of requests from ${currentModel.displayName} to ${bestAlt.model.displayName}.`,
        assumptions: bestAlt.recommendation.tradeoffs,
      });
      currentCostPico = nextCostPico;
    } else {
      steps.push({
        lever: 'model_downgrade',
        label: 'Model Downgrade',
        status: 'skipped',
        costBeforeUsd: picoToUsd(currentCostPico),
        costAfterUsd: picoToUsd(currentCostPico),
        incrementalSavingsUsd: 0,
        reason: 'Selected alternative did not reduce monthly cost.',
        assumptions: [],
      });
    }
  }

  // Step 2: Model Routing
  if (!settings.enableModelRouting) {
    steps.push({
      lever: 'model_routing',
      label: 'Model Routing',
      status: 'skipped',
      costBeforeUsd: picoToUsd(currentCostPico),
      costAfterUsd: picoToUsd(currentCostPico),
      incrementalSavingsUsd: 0,
      reason: 'Model routing disabled in optimization settings.',
      assumptions: [],
    });
  } else if (downgradeApplied) {
    steps.push({
      lever: 'model_routing',
      label: 'Model Routing',
      status: 'skipped',
      costBeforeUsd: picoToUsd(currentCostPico),
      costAfterUsd: picoToUsd(currentCostPico),
      incrementalSavingsUsd: 0,
      reason:
        'All eligible requests were already downgraded to the cheapest compatible single model; routing is skipped to prevent double-counting.',
      assumptions: [],
    });
  } else {
    const rule = settings.routingRule;
    const routingPct =
      rule?.enabled === true
        ? rule.lightweightTrafficPercentage
        : workload.qualityRequirement === 'critical'
          ? 0
          : 50;

    let targetModel: PricingModelEntry | null = null;
    if (rule?.targetModel) {
      const lookup = findPricingModel(
        rule.targetModel.provider,
        rule.targetModel.modelId,
        registry,
      );
      if (!lookup.supported || !lookup.model) {
        throw new AppError(
          `Routing target model ${rule.targetModel.provider}:${rule.targetModel.modelId} does not have verified pricing.`,
          422,
          'UNSUPPORTED_MODEL_PRICING',
        );
      }
      targetModel = lookup.model;
    } else if (classified.compatible.length > 0) {
      targetModel = classified.compatible[0].model;
    }

    if (routingPct <= 0) {
      steps.push({
        lever: 'model_routing',
        label: 'Model Routing',
        status: 'skipped',
        costBeforeUsd: picoToUsd(currentCostPico),
        costAfterUsd: picoToUsd(currentCostPico),
        incrementalSavingsUsd: 0,
        reason:
          workload.qualityRequirement === 'critical'
            ? 'Skipped automatic routing because workload quality requirement is critical.'
            : 'Routed traffic percentage is 0%.',
        assumptions: [],
      });
    } else if (!targetModel) {
      steps.push({
        lever: 'model_routing',
        label: 'Model Routing',
        status: 'skipped',
        costBeforeUsd: picoToUsd(currentCostPico),
        costAfterUsd: picoToUsd(currentCostPico),
        incrementalSavingsUsd: 0,
        reason: 'No compatible verified routing target model is cheaper than the baseline model.',
        assumptions: [],
      });
    } else {
      const compat = checkModelCompatibility(workload, targetModel);
      if (!compat.compatible) {
        steps.push({
          lever: 'model_routing',
          label: 'Model Routing',
          status: 'skipped',
          costBeforeUsd: picoToUsd(currentCostPico),
          costAfterUsd: picoToUsd(currentCostPico),
          incrementalSavingsUsd: 0,
          reason: `Routing target ${targetModel.displayName} does not satisfy workload quality, latency, or context requirements.`,
          assumptions: [],
        });
      } else {
        const routedRequests = Math.round((workload.monthlyRequests * routingPct) / 100);
        const primaryRequests = workload.monthlyRequests - routedRequests;
        const primaryPct = 100 - routingPct;

        const nextSegments: ActiveSegment[] = [];
        if (primaryRequests > 0) {
          nextSegments.push({
            requests: primaryRequests,
            percentage: primaryPct,
            model: currentModel,
            useCaching: false,
            useBatch: false,
          });
        }
        if (routedRequests > 0) {
          nextSegments.push({
            requests: routedRequests,
            percentage: routingPct,
            model: targetModel,
            useCaching: false,
            useBatch: false,
          });
        }

        const nextCostPico = sumSegmentsCostPico(nextSegments, workload, pricingWindow);
        const savingsPico = currentCostPico > nextCostPico ? currentCostPico - nextCostPico : 0n;

        if (savingsPico > 0n) {
          segments = nextSegments;
          routingAllocation = {
            primaryModel: {
              provider: currentModel.provider,
              modelId: currentModel.modelId,
              requests: primaryRequests,
              percentage: primaryPct,
            },
            routedModel: {
              provider: targetModel.provider,
              modelId: targetModel.modelId,
              requests: routedRequests,
              percentage: routingPct,
            },
          };

          steps.push({
            lever: 'model_routing',
            label: 'Model Routing',
            status: 'applied',
            costBeforeUsd: picoToUsd(currentCostPico),
            costAfterUsd: picoToUsd(nextCostPico),
            incrementalSavingsUsd: picoToUsd(savingsPico),
            reason: `Routed ${routingPct}% (${routedRequests.toLocaleString()} reqs) to ${targetModel.displayName} and kept ${primaryPct}% (${primaryRequests.toLocaleString()} reqs) on ${currentModel.displayName}.`,
            assumptions: [
              `Request split totals 100% (${primaryPct}% primary + ${routingPct}% routed).`,
              'Assumes an upstream classifier/router directs eligible requests without degrading required output quality.',
            ],
          });
          currentCostPico = nextCostPico;
        } else {
          steps.push({
            lever: 'model_routing',
            label: 'Model Routing',
            status: 'skipped',
            costBeforeUsd: picoToUsd(currentCostPico),
            costAfterUsd: picoToUsd(currentCostPico),
            incrementalSavingsUsd: 0,
            reason: 'Routing split did not reduce monthly cost.',
            assumptions: [],
          });
        }
      }
    }
  }

  // Step 3: Prompt Caching
  if (!settings.enablePromptCaching) {
    steps.push({
      lever: 'prompt_caching',
      label: 'Prompt Caching',
      status: 'skipped',
      costBeforeUsd: picoToUsd(currentCostPico),
      costAfterUsd: picoToUsd(currentCostPico),
      incrementalSavingsUsd: 0,
      reason: 'Prompt caching disabled in optimization settings.',
      assumptions: [],
    });
  } else if (workload.cacheableInputPercentage <= 0) {
    steps.push({
      lever: 'prompt_caching',
      label: 'Prompt Caching',
      status: 'skipped',
      costBeforeUsd: picoToUsd(currentCostPico),
      costAfterUsd: picoToUsd(currentCostPico),
      incrementalSavingsUsd: 0,
      reason: 'Workload specifies 0% cacheable input tokens.',
      assumptions: [],
    });
  } else {
    const cacheablePerReq = Math.floor(
      (workload.averageInputTokens * workload.cacheableInputPercentage) / 100,
    );
    const nextSegments = segments.map((seg) => ({
      ...seg,
      useCaching:
        seg.model.caching !== null && cacheablePerReq >= seg.model.caching.minimumCacheableTokens,
    }));

    const nextCostPico = sumSegmentsCostPico(nextSegments, workload, pricingWindow);
    const savingsPico = currentCostPico > nextCostPico ? currentCostPico - nextCostPico : 0n;

    if (savingsPico > 0n) {
      segments = nextSegments;
      steps.push({
        lever: 'prompt_caching',
        label: 'Prompt Caching',
        status: 'applied',
        costBeforeUsd: picoToUsd(currentCostPico),
        costAfterUsd: picoToUsd(nextCostPico),
        incrementalSavingsUsd: picoToUsd(savingsPico),
        reason: `Applied verified cached-input pricing to ${workload.cacheableInputPercentage}% (${cacheablePerReq.toLocaleString()} tokens/req) of input tokens.`,
        assumptions: [
          'Assumes repeated prompt prefixes remain warm within provider cache TTL; cache write/storage fees are excluded from per-read savings.',
        ],
      });
      currentCostPico = nextCostPico;
    } else {
      const anySupportsCaching = segments.some((s) => s.model.caching !== null);
      steps.push({
        lever: 'prompt_caching',
        label: 'Prompt Caching',
        status: 'skipped',
        costBeforeUsd: picoToUsd(currentCostPico),
        costAfterUsd: picoToUsd(currentCostPico),
        incrementalSavingsUsd: 0,
        reason: anySupportsCaching
          ? `Cacheable prefix (${cacheablePerReq} tokens/req) is below the provider's minimum cacheable token threshold.`
          : 'Active model(s) do not have verified cached-input pricing.',
        assumptions: [],
      });
    }
  }

  // Step 4: Batch Processing (mutually exclusive with caching per segment)
  if (!settings.enableBatchProcessing) {
    steps.push({
      lever: 'batch_processing',
      label: 'Batch Processing',
      status: 'skipped',
      costBeforeUsd: picoToUsd(currentCostPico),
      costAfterUsd: picoToUsd(currentCostPico),
      incrementalSavingsUsd: 0,
      reason: 'Batch processing disabled in optimization settings.',
      assumptions: [],
    });
  } else if (!workload.batchEligible) {
    steps.push({
      lever: 'batch_processing',
      label: 'Batch Processing',
      status: 'skipped',
      costBeforeUsd: picoToUsd(currentCostPico),
      costAfterUsd: picoToUsd(currentCostPico),
      incrementalSavingsUsd: 0,
      reason: 'Workload is marked not eligible for asynchronous batch processing.',
      assumptions: [],
    });
  } else {
    const nextSegments = segments.map((seg) => {
      if (!seg.model.batch) {
        return seg;
      }
      const currentSegCost = calculateModelSegmentCostPico({
        requests: seg.requests,
        averageInputTokens: workload.averageInputTokens,
        averageOutputTokens: workload.averageOutputTokens,
        model: seg.model,
        useCaching: seg.useCaching,
        cacheableInputPercentage: workload.cacheableInputPercentage,
        useBatch: false,
        pricingWindow,
      }).totalCostPico;

      const batchSegCost = calculateModelSegmentCostPico({
        requests: seg.requests,
        averageInputTokens: workload.averageInputTokens,
        averageOutputTokens: workload.averageOutputTokens,
        model: seg.model,
        useBatch: true,
        pricingWindow,
      }).totalCostPico;

      if (batchSegCost < currentSegCost) {
        return {
          ...seg,
          useBatch: true,
          useCaching: false,
        };
      }
      return seg;
    });

    const nextCostPico = sumSegmentsCostPico(nextSegments, workload, pricingWindow);
    const savingsPico = currentCostPico > nextCostPico ? currentCostPico - nextCostPico : 0n;

    if (savingsPico > 0n) {
      segments = nextSegments;
      steps.push({
        lever: 'batch_processing',
        label: 'Batch Processing',
        status: 'applied',
        costBeforeUsd: picoToUsd(currentCostPico),
        costAfterUsd: picoToUsd(nextCostPico),
        incrementalSavingsUsd: picoToUsd(savingsPico),
        reason:
          'Applied verified asynchronous Batch API pricing (superseding real-time prompt caching on batch segments to prevent double-counting).',
        assumptions: [
          'Batch processing increases response latency (asynchronous turnaround, typically up to 24 hours).',
        ],
      });
      currentCostPico = nextCostPico;
    } else {
      const anySupportsBatch = segments.some((s) => s.model.batch !== null);
      steps.push({
        lever: 'batch_processing',
        label: 'Batch Processing',
        status: 'skipped',
        costBeforeUsd: picoToUsd(currentCostPico),
        costAfterUsd: picoToUsd(currentCostPico),
        incrementalSavingsUsd: 0,
        reason: anySupportsBatch
          ? 'Prompt caching already achieves lower or equal cost than Batch API pricing.'
          : 'Active model(s) do not have verified Batch API pricing.',
        assumptions: [],
      });
    }
  }

  // Step 5: Committed Capacity (only when verified commitment pricing exists on single active model)
  const singleModel = segments.length === 1 ? segments[0].model : null;
  if (!settings.enableCommittedCapacity) {
    steps.push({
      lever: 'committed_capacity',
      label: 'Committed Capacity',
      status: 'skipped',
      costBeforeUsd: picoToUsd(currentCostPico),
      costAfterUsd: picoToUsd(currentCostPico),
      incrementalSavingsUsd: 0,
      reason: 'Committed capacity disabled in optimization settings.',
      assumptions: [],
    });
  } else if (!singleModel || !singleModel.committedCapacity) {
    steps.push({
      lever: 'committed_capacity',
      label: 'Committed Capacity',
      status: 'unavailable',
      costBeforeUsd: picoToUsd(currentCostPico),
      costAfterUsd: picoToUsd(currentCostPico),
      incrementalSavingsUsd: 0,
      reason: !singleModel
        ? 'Committed capacity is unavailable across split multi-model routing allocations.'
        : `No verified fixed committed-capacity pricing is available for ${singleModel.displayName}; marked unavailable rather than assuming a discount.`,
      assumptions: [],
    });
  } else {
    const commitEval = evaluateCommittedCapacityCostPico({
      workload,
      spec: singleModel.committedCapacity,
    });
    if (commitEval.totalCostPico < currentCostPico) {
      const savingsPico = currentCostPico - commitEval.totalCostPico;
      steps.push({
        lever: 'committed_capacity',
        label: 'Committed Capacity',
        status: 'applied',
        costBeforeUsd: picoToUsd(currentCostPico),
        costAfterUsd: picoToUsd(commitEval.totalCostPico),
        incrementalSavingsUsd: picoToUsd(savingsPico),
        reason: `Committed capacity (${singleModel.committedCapacity.name}) saves money at ${commitEval.utilizationPercent}% utilization.`,
        assumptions: [
          `Minimum duration: ${singleModel.committedCapacity.minimumDurationDays} days; region: ${singleModel.committedCapacity.regionCondition}.`,
          `Unused capacity included in commitment: ${commitEval.unusedTokens.toLocaleString()} tokens/mo.`,
        ],
      });
      currentCostPico = commitEval.totalCostPico;
    } else {
      steps.push({
        lever: 'committed_capacity',
        label: 'Committed Capacity',
        status: 'skipped',
        costBeforeUsd: picoToUsd(currentCostPico),
        costAfterUsd: picoToUsd(currentCostPico),
        incrementalSavingsUsd: 0,
        reason: `Committed capacity ($${singleModel.committedCapacity.monthlyCommitmentUsd}/mo) is more expensive than current demand (${commitEval.utilizationPercent}% utilization).`,
        assumptions: [
          `Unused capacity would be ${commitEval.unusedTokens.toLocaleString()} tokens/mo.`,
        ],
      });
    }
  }

  const safePrimaryOptimizedPico = currentCostPico < 0n ? 0n : currentCostPico;

  let additionalConditionalSavingsPico = 0n;
  let conditionalEvaluation: WorkloadConditionalEvaluation = {
    bestCandidate: null,
    potentialAdditionalMonthlySavingsUsd: 0,
    potentialAdditionalAnnualSavingsUsd: 0,
    potentialOptimizedMonthlyCostWithEvalUsd: picoToUsd(safePrimaryOptimizedPico),
    requiresEvaluation: false,
    note: 'No additional savings identified beyond validated compatible optimizations.',
  };

  if (settings.enableModelDowngrade && classified.conditional.length > 0) {
    const bestCond = classified.conditional[0];
    const cacheablePerReq = Math.floor(
      (workload.averageInputTokens * workload.cacheableInputPercentage) / 100,
    );
    const condCachingEligible =
      settings.enablePromptCaching &&
      workload.cacheableInputPercentage > 0 &&
      bestCond.model.caching !== null &&
      cacheablePerReq >= bestCond.model.caching.minimumCacheableTokens;

    const condRealTimePico = calculateModelSegmentCostPico({
      requests: workload.monthlyRequests,
      averageInputTokens: workload.averageInputTokens,
      averageOutputTokens: workload.averageOutputTokens,
      model: bestCond.model,
      useCaching: condCachingEligible,
      cacheableInputPercentage: workload.cacheableInputPercentage,
      useBatch: false,
      pricingWindow,
    }).totalCostPico;

    const condBatchPico =
      settings.enableBatchProcessing && workload.batchEligible && bestCond.model.batch !== null
        ? calculateModelSegmentCostPico({
            requests: workload.monthlyRequests,
            averageInputTokens: workload.averageInputTokens,
            averageOutputTokens: workload.averageOutputTokens,
            model: bestCond.model,
            useBatch: true,
            pricingWindow,
          }).totalCostPico
        : condRealTimePico;

    const bestCondPostLeversPico =
      condBatchPico < condRealTimePico ? condBatchPico : condRealTimePico;

    if (safePrimaryOptimizedPico > bestCondPostLeversPico) {
      additionalConditionalSavingsPico = safePrimaryOptimizedPico - bestCondPostLeversPico;
      conditionalEvaluation = {
        bestCandidate: bestCond.recommendation,
        potentialAdditionalMonthlySavingsUsd: picoToUsd(additionalConditionalSavingsPico),
        potentialAdditionalAnnualSavingsUsd: picoToUsd(additionalConditionalSavingsPico * 12n),
        potentialOptimizedMonthlyCostWithEvalUsd: picoToUsd(bestCondPostLeversPico),
        requiresEvaluation: true,
        note: `Estimated additional savings if ${bestCond.model.displayName} passes quality (${workload.qualityRequirement}) and latency (${workload.latencyRequirement}) evaluation. Compatibility classification is an estimate, not a guarantee.`,
      };
    }
  }

  return {
    baselineCostPico,
    optimizedCostPico: safePrimaryOptimizedPico,
    additionalConditionalSavingsPico,
    steps,
    routingAllocation,
    alternatives,
    alternativeGroups: {
      compatible: compatibleRecs,
      conditional: conditionalRecs,
      incompatible: classified.incompatible,
    },
    conditionalEvaluation,
  };
}
