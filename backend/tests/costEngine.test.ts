import { describe, expect, it } from 'vitest';
import {
  calculateBaselineCost,
  calculateModelSegmentCostPico,
  picoToUsd,
} from '../src/modules/cost-engine/costEngine.calculator';
import {
  checkModelCompatibility,
  evaluateCommittedCapacityCostPico,
  findAlternativeModels,
} from '../src/modules/cost-engine/costEngine.optimizations';
import { analyzeWorkloadsCost } from '../src/modules/cost-engine/costEngine.service';
import type { CostEngineWorkloadInput } from '../src/modules/cost-engine/costEngine.types';
import { PRICING_REGISTRY } from '../src/modules/pricing/pricing.registry';
import { findPricingModel } from '../src/modules/pricing/pricing.service';
import type { PricingModelEntry } from '../src/modules/pricing/pricing.types';

const BASE_WORKLOAD: CostEngineWorkloadInput = {
  id: 'wl-1',
  name: 'Customer Support Bot',
  taskType: 'customer_support',
  provider: 'openai',
  modelName: 'gpt-4o',
  monthlyRequests: 100_000,
  averageInputTokens: 2000,
  averageOutputTokens: 500,
  cacheableInputPercentage: 60,
  batchEligible: false,
  qualityRequirement: 'high',
  latencyRequirement: 'under_2s',
};

describe('Deterministic cost engine — baseline calculations', () => {
  it('1-3. calculates input, output, and combined monthly cost accurately', () => {
    const gpt4o = findPricingModel('openai', 'gpt-4o').model!;
    const baseline = calculateBaselineCost(BASE_WORKLOAD, gpt4o);

    // 100,000 * 2,000 = 200,000,000 input tokens @ $2.50/1M = $500.00
    // 100,000 * 500 = 50,000,000 output tokens @ $10.00/1M = $500.00
    expect(baseline.monthlyInputTokens).toBe(200_000_000);
    expect(baseline.monthlyOutputTokens).toBe(50_000_000);
    expect(picoToUsd(baseline.inputCostPico)).toBe(500);
    expect(picoToUsd(baseline.outputCostPico)).toBe(500);
    expect(picoToUsd(baseline.totalCostPico)).toBe(1000);
  });

  it('4. handles zero-request workloads safely without NaN or negative numbers', () => {
    const result = analyzeWorkloadsCost({
      workloads: [{ ...BASE_WORKLOAD, monthlyRequests: 0 }],
    });

    expect(result.totals.baselineMonthlyCostUsd).toBe(0);
    expect(result.totals.optimizedMonthlyCostUsd).toBe(0);
    expect(result.totals.monthlySavingsUsd).toBe(0);
    expect(result.totals.savingsPercentage).toBe(0);
    expect(result.workloads[0].alternatives).toEqual([]);
  });

  it('5. throws UNSUPPORTED_MODEL_PRICING for missing or unverified models', () => {
    expect(() =>
      analyzeWorkloadsCost({
        workloads: [{ ...BASE_WORKLOAD, modelName: 'unknown-model-x' }],
      }),
    ).toThrowError(/No verified pricing found/i);
  });
});

describe('Deterministic cost engine — model downgrade', () => {
  it('6. applies compatible alternatives to primary savings and isolates conditional/incompatible alternatives', () => {
    const compatibleWorkload: CostEngineWorkloadInput = {
      ...BASE_WORKLOAD,
      provider: 'google',
      modelName: 'gemini-3.5-flash-lite',
      qualityRequirement: 'medium',
      batchEligible: false,
      cacheableInputPercentage: 0,
    };

    const compatibleResult = analyzeWorkloadsCost({
      workloads: [compatibleWorkload],
      optimizationSettings: {
        enableModelDowngrade: true,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableModelRouting: false,
        enableCommittedCapacity: false,
      },
    });

    const compatWl = compatibleResult.workloads[0];
    expect(compatWl.appliedLevers).toEqual(['model_downgrade']);
    expect(compatWl.optimizedMonthlyCostUsd).toBeLessThan(compatWl.baselineMonthlyCostUsd);
    expect(compatWl.alternativeGroups.compatible.length).toBeGreaterThan(0);

    // For OpenAI GPT-4o (high quality), cheaper alternatives are cross-provider/lower-tier (conditional)
    const conditionalResult = analyzeWorkloadsCost({
      workloads: [BASE_WORKLOAD],
      optimizationSettings: {
        enableModelDowngrade: true,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableModelRouting: false,
        enableCommittedCapacity: false,
      },
    });

    const condWl = conditionalResult.workloads[0];
    expect(condWl.appliedLevers).toEqual([]);
    expect(condWl.optimizedMonthlyCostUsd).toBe(condWl.baselineMonthlyCostUsd);
    expect(condWl.monthlySavingsUsd).toBe(0);
    expect(condWl.alternativeGroups.conditional.length).toBeGreaterThan(0);
    expect(condWl.alternativeGroups.incompatible.length).toBeGreaterThan(0);
    expect(condWl.conditionalEvaluation.requiresEvaluation).toBe(true);
    expect(condWl.conditionalEvaluation.potentialAdditionalMonthlySavingsUsd).toBeGreaterThan(0);
    expect(condWl.alternatives.length).toBeGreaterThan(0);
    expect(condWl.alternatives.length).toBeLessThanOrEqual(3);
  });

  it('7. rejects incompatible models that fail quality or latency constraints', () => {
    const gpt4o = findPricingModel('openai', 'gpt-4o').model!;
    const haiku55 = findPricingModel('anthropic', 'claude-haiku-5-5').model!;

    // Critical quality workload must reject models that do not support critical quality
    const compat = checkModelCompatibility(
      { ...BASE_WORKLOAD, qualityRequirement: 'critical' },
      haiku55,
    );
    expect(compat.qualitySupported).toBe(false);
    expect(compat.compatible).toBe(false);

    // 500ms latency requirement must reject models that only support >=2s
    const latencyCompat = checkModelCompatibility(
      { ...BASE_WORKLOAD, latencyRequirement: 'under_500ms' },
      gpt4o,
    );
    expect(latencyCompat.latencySupported).toBe(false);
    expect(latencyCompat.compatible).toBe(false);
  });

  it('8. enforces context window constraints when selecting alternatives', () => {
    const gpt4o = findPricingModel('openai', 'gpt-4o').model!;
    const largeContextWorkload: CostEngineWorkloadInput = {
      ...BASE_WORKLOAD,
      provider: 'google',
      modelName: 'gemini-3.5-flash-lite',
      averageInputTokens: 300_000, // Exceeds GPT-4o / GPT-4o-mini 128k context and Mistral Small 256k
      averageOutputTokens: 2000,
    };

    const baseline = calculateBaselineCost(largeContextWorkload, gpt4o);
    const alts = findAlternativeModels(
      largeContextWorkload,
      gpt4o,
      baseline.totalCostPico,
      PRICING_REGISTRY,
    );

    for (const alt of alts) {
      const entry = findPricingModel(alt.model.provider, alt.model.modelId).model!;
      expect(entry.contextWindow).not.toBeNull();
      expect(entry.contextWindow!).toBeGreaterThanOrEqual(302_000);
    }
    expect(alts.some((a) => a.model.modelId === 'gpt-4o-mini')).toBe(false);
    expect(alts.some((a) => a.model.modelId === 'mistral-small-2603')).toBe(false);
  });
});

describe('Deterministic cost engine — prompt caching', () => {
  it('9. splits cached vs uncached input tokens accurately above threshold', () => {
    const gpt4o = findPricingModel('openai', 'gpt-4o').model!;
    // 100k reqs * 2000 input = 200M input. 60% cacheable = 1200 tokens/req (>= 1024 min threshold)
    // Cached = 120M @ $1.25/1M = $150; Uncached = 80M @ $2.50/1M = $200; Output = 50M @ $10/1M = $500 => $850
    const seg = calculateModelSegmentCostPico({
      requests: 100_000,
      averageInputTokens: 2000,
      averageOutputTokens: 500,
      model: gpt4o,
      useCaching: true,
      cacheableInputPercentage: 60,
    });

    expect(seg.cachedTokens).toBe(120_000_000);
    expect(seg.uncachedInputTokens).toBe(80_000_000);
    expect(picoToUsd(seg.totalCostPico)).toBe(850);
  });

  it('10. claims no caching savings when unsupported or below minimum token threshold', () => {
    // Mistral Small 4 has caching: null
    const mistralResult = analyzeWorkloadsCost({
      workloads: [
        {
          ...BASE_WORKLOAD,
          provider: 'mistral',
          modelName: 'mistral-small-latest',
          qualityRequirement: 'medium',
          cacheableInputPercentage: 80,
        },
      ],
      optimizationSettings: {
        enableModelDowngrade: false,
        enablePromptCaching: true,
        enableBatchProcessing: false,
        enableModelRouting: false,
        enableCommittedCapacity: false,
      },
    });
    expect(mistralResult.workloads[0].appliedLevers).toEqual([]);
    expect(mistralResult.workloads[0].monthlySavingsUsd).toBe(0);

    // GPT-4o with 500 input tokens * 50% = 250 cacheable tokens (< 1024 minimum)
    const belowThreshold = analyzeWorkloadsCost({
      workloads: [
        {
          ...BASE_WORKLOAD,
          averageInputTokens: 500,
          cacheableInputPercentage: 50,
        },
      ],
      optimizationSettings: {
        enableModelDowngrade: false,
        enablePromptCaching: true,
        enableBatchProcessing: false,
        enableModelRouting: false,
        enableCommittedCapacity: false,
      },
    });
    expect(belowThreshold.workloads[0].appliedLevers).toEqual([]);
    expect(belowThreshold.workloads[0].monthlySavingsUsd).toBe(0);
  });
});

describe('Deterministic cost engine — batch processing', () => {
  it('11. applies batch discount when workload is batchEligible', () => {
    const result = analyzeWorkloadsCost({
      workloads: [{ ...BASE_WORKLOAD, batchEligible: true, cacheableInputPercentage: 0 }],
      optimizationSettings: {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: true,
        enableModelRouting: false,
        enableCommittedCapacity: false,
      },
    });

    const wl = result.workloads[0];
    expect(wl.appliedLevers).toEqual(['batch_processing']);
    expect(wl.optimizedMonthlyCostUsd).toBe(500);
    expect(wl.monthlySavingsUsd).toBe(500);
    const batchStep = wl.optimizationSteps.find((s) => s.lever === 'batch_processing')!;
    expect(batchStep.assumptions.join(' ')).toMatch(/latency/i);
  });

  it('12. applies no batch discount when workload is not eligible', () => {
    const result = analyzeWorkloadsCost({
      workloads: [{ ...BASE_WORKLOAD, batchEligible: false }],
      optimizationSettings: {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: true,
        enableModelRouting: false,
        enableCommittedCapacity: false,
      },
    });

    expect(result.workloads[0].appliedLevers).toEqual([]);
    expect(result.workloads[0].monthlySavingsUsd).toBe(0);
  });
});

describe('Deterministic cost engine — model routing', () => {
  it('13. splits requests accurately with percentages totaling 100%', () => {
    const result = analyzeWorkloadsCost({
      workloads: [BASE_WORKLOAD],
      optimizationSettings: {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableModelRouting: true,
        enableCommittedCapacity: false,
        routingRule: {
          enabled: true,
          lightweightTrafficPercentage: 70,
          targetModel: { provider: 'anthropic', modelId: 'claude-haiku-5-5' },
        },
      },
    });

    const wl = result.workloads[0];
    expect(wl.appliedLevers).toEqual(['model_routing']);
    expect(wl.routingAllocation).toBeDefined();
    expect(
      wl.routingAllocation!.primaryModel.percentage + wl.routingAllocation!.routedModel.percentage,
    ).toBe(100);
    expect(
      wl.routingAllocation!.primaryModel.requests + wl.routingAllocation!.routedModel.requests,
    ).toBe(BASE_WORKLOAD.monthlyRequests);
    expect(wl.routingAllocation!.routedModel.requests).toBe(70_000);
    expect(wl.routingAllocation!.primaryModel.requests).toBe(30_000);
  });

  it('14. enforces quality constraints in model routing', () => {
    const result = analyzeWorkloadsCost({
      workloads: [{ ...BASE_WORKLOAD, qualityRequirement: 'critical' }],
      optimizationSettings: {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableModelRouting: true,
        enableCommittedCapacity: false,
        routingRule: {
          enabled: true,
          lightweightTrafficPercentage: 60,
          targetModel: { provider: 'anthropic', modelId: 'claude-haiku-5-5' }, // does not support critical
        },
      },
    });

    const wl = result.workloads[0];
    expect(wl.appliedLevers).toEqual([]);
    expect(wl.monthlySavingsUsd).toBe(0);
    expect(wl.skippedLevers.find((s) => s.lever === 'model_routing')?.reason).toMatch(
      /quality, latency, or context/i,
    );
  });

  it('15. rejects routing to unknown-price models (fails closed)', () => {
    expect(() =>
      analyzeWorkloadsCost({
        workloads: [BASE_WORKLOAD],
        optimizationSettings: {
          enableModelDowngrade: false,
          enablePromptCaching: false,
          enableBatchProcessing: false,
          enableModelRouting: true,
          enableCommittedCapacity: false,
          routingRule: {
            enabled: true,
            lightweightTrafficPercentage: 50,
            targetModel: { provider: 'openai', modelId: 'unverified-model-id' },
          },
        },
      }),
    ).toThrowError(/does not have verified pricing/i);
  });
});

describe('Deterministic cost engine — committed capacity', () => {
  const COMMITTED_TEST_MODEL: PricingModelEntry = {
    ...findPricingModel('openai', 'gpt-4o').model!,
    committedCapacity: {
      name: 'Verified Monthly Provisioned Tier',
      monthlyCommitmentUsd: 600,
      includedTotalTokensPerMonth: 300_000_000,
      overageInputUsdPerMillionTokens: 2.5,
      overageOutputUsdPerMillionTokens: 10.0,
      minimumDurationDays: 30,
      regionCondition: 'us-central1',
      notes: 'Deterministic test fixture with explicit commitment terms.',
    },
  };

  it('16. applies committed capacity when cheaper than on-demand demand', () => {
    const result = analyzeWorkloadsCost({
      workloads: [BASE_WORKLOAD], // $1000/mo on-demand, 250M total tokens <= 300M included
      registry: [COMMITTED_TEST_MODEL],
      optimizationSettings: {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableModelRouting: false,
        enableCommittedCapacity: true,
      },
    });

    const wl = result.workloads[0];
    expect(wl.appliedLevers).toEqual(['committed_capacity']);
    expect(wl.optimizedMonthlyCostUsd).toBe(600);
    expect(wl.monthlySavingsUsd).toBe(400);
  });

  it('17. skips committed capacity when low utilization makes commitment more expensive', () => {
    const lowUtilWorkload: CostEngineWorkloadInput = {
      ...BASE_WORKLOAD,
      monthlyRequests: 10_000, // $100/mo on-demand vs $600/mo commitment
    };

    const evalDetails = evaluateCommittedCapacityCostPico({
      workload: lowUtilWorkload,
      spec: COMMITTED_TEST_MODEL.committedCapacity!,
    });
    expect(picoToUsd(evalDetails.totalCostPico)).toBe(600);
    expect(evalDetails.unusedTokens).toBe(275_000_000);

    const result = analyzeWorkloadsCost({
      workloads: [lowUtilWorkload],
      registry: [COMMITTED_TEST_MODEL],
      optimizationSettings: {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableModelRouting: false,
        enableCommittedCapacity: true,
      },
    });

    const wl = result.workloads[0];
    expect(wl.appliedLevers).toEqual([]);
    expect(wl.optimizedMonthlyCostUsd).toBe(100);
    expect(wl.skippedLevers.find((s) => s.lever === 'committed_capacity')?.reason).toMatch(
      /more expensive/i,
    );
  });

  it('18. marks committed capacity unavailable when public commitment pricing is absent', () => {
    const result = analyzeWorkloadsCost({
      workloads: [BASE_WORKLOAD],
      optimizationSettings: {
        enableModelDowngrade: false,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableModelRouting: false,
        enableCommittedCapacity: true,
      },
    });

    const commitStep = result.workloads[0].optimizationSteps.find(
      (s) => s.lever === 'committed_capacity',
    )!;
    expect(commitStep.status).toBe('unavailable');
    expect(commitStep.incrementalSavingsUsd).toBe(0);
  });
});

describe('Deterministic cost engine — combined optimizations & invariants', () => {
  it('19-20. prevents double-counting across levers and ensures optimized cost is non-negative and <= baseline', () => {
    const workload: CostEngineWorkloadInput = {
      ...BASE_WORKLOAD,
      provider: 'google',
      modelName: 'gemini-3.5-flash-lite',
      qualityRequirement: 'medium',
      batchEligible: true,
      cacheableInputPercentage: 60,
    };

    const result = analyzeWorkloadsCost({
      workloads: [workload],
      optimizationSettings: {
        enableModelDowngrade: true,
        enablePromptCaching: true,
        enableBatchProcessing: true,
        enableModelRouting: true,
        enableCommittedCapacity: true,
      },
    });

    const wl = result.workloads[0];
    // Model downgrade moves 100% of requests to cheapest compatible model, so model_routing must be skipped
    expect(wl.appliedLevers).toContain('model_downgrade');
    expect(wl.appliedLevers).not.toContain('model_routing');

    // Sum of incremental savings across steps must equal total savings (no double-counting)
    const sumStepSavings = Number(
      wl.optimizationSteps.reduce((acc, s) => acc + s.incrementalSavingsUsd, 0).toFixed(4),
    );
    expect(sumStepSavings).toBeCloseTo(wl.monthlySavingsUsd, 3);

    // Optimized cost is non-negative and savings never exceed baseline
    expect(wl.optimizedMonthlyCostUsd).toBeGreaterThanOrEqual(0);
    expect(wl.monthlySavingsUsd).toBeLessThanOrEqual(wl.baselineMonthlyCostUsd);
    expect(wl.savingsPercentage).toBeLessThanOrEqual(100);
    expect(wl.savingsPercentage).toBeGreaterThanOrEqual(0);
  });

  it('produces identical deterministic outputs for repeated runs and aggregates multi-workload totals', () => {
    const workloads: CostEngineWorkloadInput[] = [
      BASE_WORKLOAD,
      {
        id: 'wl-2',
        name: 'Nightly Summarizer',
        taskType: 'summarization',
        provider: 'google',
        modelName: 'gemini-3.5-flash-lite',
        monthlyRequests: 50_000,
        averageInputTokens: 3000,
        averageOutputTokens: 400,
        cacheableInputPercentage: 50,
        batchEligible: true,
        qualityRequirement: 'medium',
        latencyRequirement: 'flexible',
      },
    ];

    const run1 = analyzeWorkloadsCost({ workloads });
    const run2 = analyzeWorkloadsCost({ workloads });

    expect(run1).toEqual(run2);
    expect(run1.totals.workloadCount).toBe(2);
    expect(run1.totals.baselineMonthlyCostUsd).toBeCloseTo(
      run1.workloads[0].baselineMonthlyCostUsd + run1.workloads[1].baselineMonthlyCostUsd,
      4,
    );
    expect(run1.totals.annualSavingsUsd).toBeCloseTo(run1.totals.monthlySavingsUsd * 12, 3);
  });

  it('excludes deprecated OpenAI models from recommendations & routing while preserving baseline cost support', () => {
    const gpt41Mini = findPricingModel('openai', 'gpt-4.1-mini').model!;
    const gpt4oMini = findPricingModel('openai', 'gpt-4o-mini').model!;
    expect(gpt41Mini.status).toBe('deprecated');
    expect(gpt4oMini.status).toBe('deprecated');

    const result = analyzeWorkloadsCost({
      workloads: [{ ...BASE_WORKLOAD, modelName: 'gpt-4.1' }],
      optimizationSettings: {
        enableModelDowngrade: true,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableModelRouting: true,
        enableCommittedCapacity: false,
        routingRule: {
          enabled: true,
          lightweightTrafficPercentage: 50,
          targetModel: { provider: 'openai', modelId: 'gpt-4o-mini' },
        },
      },
    });

    const wl = result.workloads[0];
    expect(wl.baselineMonthlyCostUsd).toBeGreaterThan(0);
    expect(wl.alternatives.some((alt) => alt.provider === 'openai')).toBe(false);
    expect(wl.appliedLevers).not.toContain('model_routing');
    expect(wl.skippedLevers.find((s) => s.lever === 'model_routing')?.reason).toMatch(
      /quality, latency, or context/i,
    );
  });

  it('applies corrected Anthropic Claude Sonnet 5.5 cached-read pricing ($0.10/1M)', () => {
    const sonnet = findPricingModel('anthropic', 'claude-sonnet-5-5').model!;
    const workload: CostEngineWorkloadInput = {
      id: 'sonnet-cache',
      name: 'Code Review Pipeline',
      taskType: 'code_generation',
      provider: 'anthropic',
      modelName: 'claude-sonnet-5-5',
      monthlyRequests: 100_000,
      averageInputTokens: 4000,
      averageOutputTokens: 400,
      cacheableInputPercentage: 50,
      batchEligible: false,
      qualityRequirement: 'critical',
      latencyRequirement: 'under_2s',
    };

    const result = analyzeWorkloadsCost({
      workloads: [workload],
      optimizationSettings: {
        enableModelDowngrade: false,
        enablePromptCaching: true,
        enableBatchProcessing: false,
        enableModelRouting: false,
        enableCommittedCapacity: false,
      },
    });

    const wl = result.workloads[0];
    const monthlyInputTokens = workload.monthlyRequests * workload.averageInputTokens;
    const monthlyOutputTokens = workload.monthlyRequests * workload.averageOutputTokens;
    const cachedTokens = monthlyInputTokens * (workload.cacheableInputPercentage / 100);
    const uncachedInputTokens = monthlyInputTokens - cachedTokens;

    const expectedBaseline =
      (monthlyInputTokens / 1_000_000) * sonnet.inputUsdPerMillionTokens +
      (monthlyOutputTokens / 1_000_000) * sonnet.outputUsdPerMillionTokens;
    const expectedOptimized =
      (cachedTokens / 1_000_000) * sonnet.caching!.cachedInputUsdPerMillionTokens +
      (uncachedInputTokens / 1_000_000) * sonnet.inputUsdPerMillionTokens +
      (monthlyOutputTokens / 1_000_000) * sonnet.outputUsdPerMillionTokens;

    expect(sonnet.caching!.cachedInputUsdPerMillionTokens).toBe(0.1);
    expect(wl.baselineMonthlyCostUsd).toBe(expectedBaseline);
    expect(wl.optimizedMonthlyCostUsd).toBe(expectedOptimized);
    expect(wl.monthlySavingsUsd).toBe(expectedBaseline - expectedOptimized);
  });

  it('uses conservative DeepSeek Peak rates by default and accurately applies Off-Peak UTC rates', () => {
    const deepseek = findPricingModel('deepseek', 'deepseek-flash').model!;
    const workload: CostEngineWorkloadInput = {
      id: 'ds-1',
      name: 'High-Volume Classifier',
      taskType: 'classification',
      provider: 'deepseek',
      modelName: 'deepseek-flash',
      monthlyRequests: 100_000,
      averageInputTokens: 1000,
      averageOutputTokens: 200,
      cacheableInputPercentage: 50,
      batchEligible: false,
      qualityRequirement: 'medium',
      latencyRequirement: 'under_2s',
    };

    const peakAnalysis = analyzeWorkloadsCost({
      workloads: [workload],
      optimizationSettings: {
        enableModelDowngrade: false,
        enablePromptCaching: true,
        enableBatchProcessing: false,
        enableModelRouting: false,
        enableCommittedCapacity: false,
        pricingWindow: 'peak',
      },
    });
    const offPeakAnalysis = analyzeWorkloadsCost({
      workloads: [workload],
      optimizationSettings: {
        enableModelDowngrade: false,
        enablePromptCaching: true,
        enableBatchProcessing: false,
        enableModelRouting: false,
        enableCommittedCapacity: false,
        pricingWindow: 'off_peak',
      },
    });

    const peakRates = deepseek.timeOfDayPricing!.peak;
    const offPeakRates = deepseek.timeOfDayPricing!.offPeak;
    const expectedPeakBaseline =
      100 * peakRates.inputUsdPerMillionTokens + 20 * peakRates.outputUsdPerMillionTokens;
    const expectedOffPeakBaseline =
      100 * offPeakRates.inputUsdPerMillionTokens + 20 * offPeakRates.outputUsdPerMillionTokens;

    expect(peakAnalysis.workloads[0].baselineMonthlyCostUsd).toBe(expectedPeakBaseline);
    expect(offPeakAnalysis.workloads[0].baselineMonthlyCostUsd).toBe(expectedOffPeakBaseline);
    expect(offPeakAnalysis.workloads[0].optimizedMonthlyCostUsd).toBeCloseTo(
      peakAnalysis.workloads[0].optimizedMonthlyCostUsd / 2,
      4,
    );
  });

  it('separates validated compatible savings from conditional $1,290/mo evaluation savings in the two-workload audit example', () => {
    const workloads: CostEngineWorkloadInput[] = [
      {
        id: 'audit-support',
        name: 'Support',
        taskType: 'customer_support',
        provider: 'openai',
        modelName: 'gpt-4o',
        monthlyRequests: 200_000,
        averageInputTokens: 1500,
        averageOutputTokens: 300,
        cacheableInputPercentage: 40,
        batchEligible: false,
        qualityRequirement: 'high',
        latencyRequirement: 'under_2s',
      },
      {
        id: 'audit-nightly',
        name: 'Nightly Summarizer',
        taskType: 'summarization',
        provider: 'google',
        modelName: 'gemini-3.5-flash-lite',
        monthlyRequests: 50_000,
        averageInputTokens: 3000,
        averageOutputTokens: 400,
        cacheableInputPercentage: 50,
        batchEligible: true,
        qualityRequirement: 'medium',
        latencyRequirement: 'flexible',
      },
    ];

    const gpt4o = findPricingModel('openai', 'gpt-4o').model!;
    const haiku55 = findPricingModel('anthropic', 'claude-haiku-5-5').model!;
    const gemini35Lite = findPricingModel('google', 'gemini-3.5-flash-lite').model!;
    const gemini25Lite = findPricingModel('google', 'gemini-2.5-flash-lite').model!;

    // Derive Workload 1 (Support) — cross-provider/tier Haiku 5.5 is conditional (excluded from primary)
    const wl1Base =
      ((200_000 * 1500) / 1_000_000) * gpt4o.inputUsdPerMillionTokens +
      ((200_000 * 300) / 1_000_000) * gpt4o.outputUsdPerMillionTokens;
    const wl1ConditionalHaiku =
      ((200_000 * 1500) / 1_000_000) * haiku55.inputUsdPerMillionTokens +
      ((200_000 * 300) / 1_000_000) * haiku55.outputUsdPerMillionTokens;
    const wl1ConditionalAdditionalSavings = wl1Base - wl1ConditionalHaiku;

    // Derive Workload 2 (Nightly Summarizer) — same-provider same-tier Gemini 2.5 Flash-Lite is compatible
    const wl2Base =
      ((50_000 * 3000) / 1_000_000) * gemini35Lite.inputUsdPerMillionTokens +
      ((50_000 * 400) / 1_000_000) * gemini35Lite.outputUsdPerMillionTokens;
    const wl2Downgraded =
      ((50_000 * 3000) / 1_000_000) * gemini25Lite.inputUsdPerMillionTokens +
      ((50_000 * 400) / 1_000_000) * gemini25Lite.outputUsdPerMillionTokens;
    const wl2Cached =
      ((50_000 * 1500) / 1_000_000) * gemini25Lite.caching!.cachedInputUsdPerMillionTokens +
      ((50_000 * 1500) / 1_000_000) * gemini25Lite.inputUsdPerMillionTokens +
      ((50_000 * 400) / 1_000_000) * gemini25Lite.outputUsdPerMillionTokens;
    const wl2Batched =
      ((50_000 * 3000) / 1_000_000) * gemini25Lite.batch!.inputUsdPerMillionTokens +
      ((50_000 * 400) / 1_000_000) * gemini25Lite.batch!.outputUsdPerMillionTokens;

    const expectedTotalBase = wl1Base + wl2Base;
    const expectedPrimaryOpt = wl1Base + wl2Batched; // Conditional Haiku savings are NEVER included here
    const expectedPrimarySavings = expectedTotalBase - expectedPrimaryOpt;
    const expectedPotentialCombinedOpt = wl1ConditionalHaiku + wl2Batched;
    const expectedCombinedPct = Number(
      (((expectedTotalBase - expectedPotentialCombinedOpt) / expectedTotalBase) * 100).toFixed(2),
    );

    const analysis = analyzeWorkloadsCost({ workloads });
    const [supportRes, nightlyRes] = analysis.workloads;

    // Support: uncertain cross-provider/tier switch excluded from primary savings, surfaced separately
    expect(supportRes.baselineMonthlyCostUsd).toBe(wl1Base);
    expect(supportRes.optimizedMonthlyCostUsd).toBe(wl1Base);
    expect(supportRes.monthlySavingsUsd).toBe(0);
    expect(supportRes.appliedLevers).toEqual([]);
    expect(supportRes.alternativeGroups.compatible).toEqual([]);
    expect(supportRes.alternativeGroups.conditional.length).toBeGreaterThan(0);
    expect(supportRes.alternativeGroups.conditional[0].compatibility.isEstimateOnly).toBe(true);
    expect(supportRes.conditionalEvaluation.requiresEvaluation).toBe(true);
    expect(supportRes.conditionalEvaluation.potentialAdditionalMonthlySavingsUsd).toBe(
      wl1ConditionalAdditionalSavings,
    );
    expect(supportRes.conditionalEvaluation.potentialOptimizedMonthlyCostWithEvalUsd).toBe(
      wl1ConditionalHaiku,
    );
    expect(supportRes.skippedLevers.find((s) => s.lever === 'prompt_caching')?.reason).toMatch(
      /minimum cacheable token threshold/i,
    );

    // Nightly Summarizer: compatible optimizations contribute directly without conditional upside
    expect(nightlyRes.baselineMonthlyCostUsd).toBe(wl2Base);
    expect(nightlyRes.optimizedMonthlyCostUsd).toBe(wl2Batched);
    expect(nightlyRes.appliedLevers).toEqual([
      'model_downgrade',
      'prompt_caching',
      'batch_processing',
    ]);
    const cachingStep = nightlyRes.optimizationSteps.find((s) => s.lever === 'prompt_caching')!;
    const batchStep = nightlyRes.optimizationSteps.find((s) => s.lever === 'batch_processing')!;
    expect(cachingStep.costAfterUsd).toBe(wl2Cached);
    expect(batchStep.costBeforeUsd).toBe(wl2Cached);
    expect(batchStep.costAfterUsd).toBe(wl2Batched);
    expect(cachingStep.incrementalSavingsUsd + batchStep.incrementalSavingsUsd).toBe(
      wl2Downgraded - wl2Batched,
    );
    expect(nightlyRes.conditionalEvaluation.requiresEvaluation).toBe(false);

    // Totals: primary savings exclude conditional alternatives; potential savings are tracked separately
    expect(analysis.totals.baselineMonthlyCostUsd).toBe(expectedTotalBase);
    expect(analysis.totals.optimizedMonthlyCostUsd).toBe(expectedPrimaryOpt);
    expect(analysis.totals.monthlySavingsUsd).toBe(expectedPrimarySavings);
    expect(analysis.totals.annualSavingsUsd).toBe(expectedPrimarySavings * 12);
    expect(analysis.totals.potentialAdditionalMonthlySavingsUsd).toBe(
      wl1ConditionalAdditionalSavings,
    );
    expect(analysis.totals.potentialCombinedMonthlyCostUsd).toBe(expectedPotentialCombinedOpt);
    expect(analysis.totals.potentialCombinedSavingsPercentage).toBe(expectedCombinedPct);
    expect(analysis.suitabilityDisclaimer).toMatch(/not empirical guarantees/i);
  });

  it('computes conditional savings relative to compatible optimized spend without carrying over source-model caching or summing mutually exclusive alternatives', () => {
    const workload: CostEngineWorkloadInput = {
      id: 'audit-critical-gpt4o',
      name: 'Critical Reasoning Pipeline',
      taskType: 'reasoning',
      provider: 'openai',
      modelName: 'gpt-4o',
      monthlyRequests: 120_000,
      averageInputTokens: 4500,
      averageOutputTokens: 600,
      cacheableInputPercentage: 60,
      batchEligible: false,
      qualityRequirement: 'critical',
      latencyRequirement: 'under_2s',
    };

    const gpt4o = findPricingModel('openai', 'gpt-4o').model!;
    const mistralLarge = findPricingModel('mistral', 'mistral-large-4').model!;
    const sonnet55 = findPricingModel('anthropic', 'claude-sonnet-5-5').model!;

    const monthlyInM = (workload.monthlyRequests * workload.averageInputTokens) / 1_000_000; // 540M
    const monthlyOutM = (workload.monthlyRequests * workload.averageOutputTokens) / 1_000_000; // 72M
    const cachedInM = monthlyInM * (workload.cacheableInputPercentage / 100); // 324M
    const uncachedInM = monthlyInM - cachedInM; // 216M

    const expectedBaseline =
      monthlyInM * gpt4o.inputUsdPerMillionTokens + monthlyOutM * gpt4o.outputUsdPerMillionTokens; // $2,070
    const expectedCompatibleOpt =
      cachedInM * gpt4o.caching!.cachedInputUsdPerMillionTokens +
      uncachedInM * gpt4o.inputUsdPerMillionTokens +
      monthlyOutM * gpt4o.outputUsdPerMillionTokens; // $1,665
    const expectedValidatedSavings = expectedBaseline - expectedCompatibleOpt; // $405

    const expectedMistralStandalone =
      monthlyInM * mistralLarge.inputUsdPerMillionTokens +
      monthlyOutM * mistralLarge.outputUsdPerMillionTokens; // $529.20 (no GPT-4o caching carry-over)
    const expectedSonnetStandalone =
      monthlyInM * sonnet55.inputUsdPerMillionTokens +
      monthlyOutM * sonnet55.outputUsdPerMillionTokens; // $1,800.00 (> $1,665 compatible optimized)

    const expectedAdditionalVsCompatible = expectedCompatibleOpt - expectedMistralStandalone; // $1,135.80
    const expectedCombinedSavings = expectedBaseline - expectedMistralStandalone; // $1,540.80
    const expectedCombinedPct = Number(
      ((expectedCombinedSavings / expectedBaseline) * 100).toFixed(2),
    ); // 74.43%

    const result = analyzeWorkloadsCost({ workloads: [workload] });
    const wl = result.workloads[0];

    // Primary compatible results
    expect(result.totals.baselineMonthlyCostUsd).toBe(expectedBaseline);
    expect(result.totals.optimizedMonthlyCostUsd).toBe(expectedCompatibleOpt);
    expect(result.totals.monthlySavingsUsd).toBe(expectedValidatedSavings);
    expect(wl.appliedLevers).toEqual(['prompt_caching']);

    // Mutually exclusive conditional alternatives remain marked for evaluation
    expect(wl.alternativeGroups.conditional.length).toBe(2);
    expect(wl.alternativeGroups.conditional.every((a) => a.compatibility.isEstimateOnly)).toBe(
      true,
    );
    expect(
      wl.alternativeGroups.conditional.every(
        (a) => a.qualitySuitability === 'uncertain_needs_eval',
      ),
    ).toBe(true);

    // Conditional upside picks only the single best alternative ($529.20) vs compatible ($1,665)
    expect(result.totals.potentialAdditionalMonthlySavingsUsd).toBe(expectedAdditionalVsCompatible);
    expect(result.totals.potentialCombinedMonthlyCostUsd).toBe(expectedMistralStandalone);
    expect(result.totals.potentialCombinedSavingsPercentage).toBe(expectedCombinedPct);
    expect(wl.conditionalEvaluation.note).toMatch(/critical.*under_2s|relative to compatible/i);

    // Alternative costing more than compatible optimized spend ($1,800 > $1,665) yields $0 upside
    expect(expectedSonnetStandalone).toBeGreaterThan(expectedCompatibleOpt);
    const sonnetOnlyResult = analyzeWorkloadsCost({
      workloads: [workload],
      registry: [gpt4o, sonnet55],
    });
    expect(sonnetOnlyResult.totals.optimizedMonthlyCostUsd).toBe(expectedCompatibleOpt);
    expect(sonnetOnlyResult.totals.potentialAdditionalMonthlySavingsUsd).toBe(0);
    expect(sonnetOnlyResult.workloads[0].conditionalEvaluation.requiresEvaluation).toBe(false);
    expect(sonnetOnlyResult.totals.potentialCombinedMonthlyCostUsd).toBe(expectedCompatibleOpt);
  });
});
