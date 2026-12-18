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
  OptimizationLeverId,
  OptimizationSettingsInput,
  OptimizationStepResult,
  RoutingAllocationSummary,
} from './costEngine.types';

export const CALCULATION_SEQUENCE: OptimizationLeverId[] = [
  'model_downgrade',
  'model_routing',
  'prompt_caching',
  'batch_processing',
  'committed_capacity',
];

export const DOUBLE_COUNTING_GUARDS: string[] = [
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

export function findAlternativeModels(
  workload: CostEngineWorkloadInput,
  currentModel: PricingModelEntry,
  baselineCostPico: bigint,
  registry: readonly PricingModelEntry[],
  pricingWindow: PricingWindowMode = 'peak',
): Array<{
  model: PricingModelEntry;
  estimatedCostPico: bigint;
  recommendation: AlternativeModelRecommendation;
}> {
  const candidates: Array<{
    model: PricingModelEntry;
    estimatedCostPico: bigint;
    recommendation: AlternativeModelRecommendation;
  }> = [];

  for (const candidate of registry) {
    if (
      candidate.provider === currentModel.provider &&
      candidate.modelId === currentModel.modelId
    ) {
      continue;
    }

    const compat = checkModelCompatibility(workload, candidate);
    if (!compat.compatible) {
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
    const candidateRates = resolveEffectiveRates(
      candidate,
      workload.averageInputTokens,
      pricingWindow,
    );

    candidates.push({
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
        compatibility: {
          qualitySupported: compat.qualitySupported,
          latencySupported: compat.latencySupported,
          contextWindowSupported: compat.contextWindowSupported,
        },
        tradeoffs,
        sourceUrl: candidate.sourceUrl,
        lastVerifiedDate: candidate.lastVerifiedDate,
      },
    });
  }

  candidates.sort((a, b) => {
    if (a.estimatedCostPico < b.estimatedCostPico) return -1;
    if (a.estimatedCostPico > b.estimatedCostPico) return 1;
    return `${a.model.provider}:${a.model.modelId}`.localeCompare(
      `${b.model.provider}:${b.model.modelId}`,
    );
  });

  return candidates.slice(0, 3);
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
  steps: OptimizationStepResult[];
  routingAllocation?: RoutingAllocationSummary;
  alternatives: AlternativeModelRecommendation[];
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
      steps: zeroSteps,
      alternatives: [],
    };
  }

  const alternativeCandidates = findAlternativeModels(
    workload,
    currentModel,
    baselineCostPico,
    registry,
    pricingWindow,
  );
  const alternatives = alternativeCandidates.map((c) => c.recommendation);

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
  } else if (alternativeCandidates.length === 0) {
    steps.push({
      lever: 'model_downgrade',
      label: 'Model Downgrade',
      status: 'skipped',
      costBeforeUsd: picoToUsd(currentCostPico),
      costAfterUsd: picoToUsd(currentCostPico),
      incrementalSavingsUsd: 0,
      reason:
        'No cheaper active verified model meets all quality, latency, and context window constraints.',
      assumptions: [],
    });
  } else {
    const bestAlt = alternativeCandidates[0];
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
    } else if (alternativeCandidates.length > 0) {
      targetModel = alternativeCandidates[0].model;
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

  return {
    baselineCostPico,
    optimizedCostPico: currentCostPico < 0n ? 0n : currentCostPico,
    steps,
    routingAllocation,
    alternatives,
  };
}
