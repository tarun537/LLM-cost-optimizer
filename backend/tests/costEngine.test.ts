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
  it('6. selects cheaper compatible alternative models (up to 3)', () => {
    const result = analyzeWorkloadsCost({
      workloads: [BASE_WORKLOAD],
      optimizationSettings: {
        enableModelDowngrade: true,
        enablePromptCaching: false,
        enableBatchProcessing: false,
        enableModelRouting: false,
        enableCommittedCapacity: false,
      },
    });

    const wl = result.workloads[0];
    expect(wl.appliedLevers).toEqual(['model_downgrade']);
    expect(wl.optimizedMonthlyCostUsd).toBeLessThan(wl.baselineMonthlyCostUsd);
    expect(wl.alternatives.length).toBeGreaterThan(0);
    expect(wl.alternatives.length).toBeLessThanOrEqual(3);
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
    expect(alts.some((a) => a.model.modelId === 'mistral-small-latest')).toBe(false);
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
          targetModel: { provider: 'openai', modelId: 'gpt-4o-mini' },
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
          targetModel: { provider: 'openai', modelId: 'gpt-4o-mini' }, // does not support critical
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
});
