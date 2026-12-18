import { describe, expect, it } from 'vitest';
import {
  buildMonthlyCostComparisonData,
  buildOptimizationImpactData,
  buildWorkloadComparisonData,
} from '@/features/dashboard/chartData';
import type { CostAnalysisSummary, WorkloadCostAnalysisResult } from '@/types/costEngine';

function createWorkloadResult(
  overrides: Partial<WorkloadCostAnalysisResult> = {},
): WorkloadCostAnalysisResult {
  return {
    workloadId: 'wl-1',
    workloadName: 'Support',
    taskType: 'customer_support',
    currentModel: {
      provider: 'openai',
      modelId: 'gpt-4o',
      displayName: 'GPT-4o',
      inputUsdPerMillionTokens: 2.5,
      outputUsdPerMillionTokens: 10,
      sourceUrl: 'https://openai.com/api/pricing/',
      lastVerifiedDate: '2026-12-18',
    },
    usageSummary: {
      monthlyRequests: 200000,
      monthlyInputTokens: 300000000,
      monthlyOutputTokens: 60000000,
    },
    baselineMonthlyCostUsd: 1350,
    baselineInputCostUsd: 750,
    baselineOutputCostUsd: 600,
    optimizedMonthlyCostUsd: 1350,
    monthlySavingsUsd: 0,
    annualSavingsUsd: 0,
    savingsPercentage: 0,
    optimizationSteps: [],
    appliedLevers: [],
    skippedLevers: [],
    alternatives: [],
    alternativeGroups: { compatible: [], conditional: [], incompatible: [] },
    conditionalEvaluation: {
      bestCandidate: null,
      potentialAdditionalMonthlySavingsUsd: 1290,
      potentialAdditionalAnnualSavingsUsd: 15480,
      potentialOptimizedMonthlyCostWithEvalUsd: 60,
      requiresEvaluation: true,
      note: 'Requires quality evaluation.',
    },
    ...overrides,
  };
}

describe('Dashboard chart data helpers', () => {
  it('builds monthly comparison strictly from compatible totals (never conditional savings)', () => {
    const totals: CostAnalysisSummary['totals'] = {
      workloadCount: 2,
      baselineMonthlyCostUsd: 1445,
      optimizedMonthlyCostUsd: 1361.5,
      monthlySavingsUsd: 83.5,
      annualSavingsUsd: 1002,
      savingsPercentage: 5.78,
      potentialAdditionalMonthlySavingsUsd: 1290,
      potentialAdditionalAnnualSavingsUsd: 15480,
      potentialCombinedMonthlyCostUsd: 71.5,
      potentialCombinedSavingsPercentage: 95.05,
    };

    const chart = buildMonthlyCostComparisonData(totals);
    expect(chart).toEqual({
      baselineUsd: 1445,
      optimizedUsd: 1361.5,
      savingsUsd: 83.5,
      savingsPercentage: 5.78,
      maxValueUsd: 1445,
    });
  });

  it('returns null monthly chart and empty workload/impact arrays when spend and savings are zero', () => {
    expect(
      buildMonthlyCostComparisonData({
        workloadCount: 1,
        baselineMonthlyCostUsd: 0,
        optimizedMonthlyCostUsd: 0,
        monthlySavingsUsd: 0,
        annualSavingsUsd: 0,
        savingsPercentage: 0,
        potentialAdditionalMonthlySavingsUsd: 0,
        potentialAdditionalAnnualSavingsUsd: 0,
        potentialCombinedMonthlyCostUsd: 0,
        potentialCombinedSavingsPercentage: 0,
      }),
    ).toBeNull();

    const zeroWl = createWorkloadResult({ baselineMonthlyCostUsd: 0, optimizedMonthlyCostUsd: 0 });
    expect(buildWorkloadComparisonData([zeroWl]).items).toEqual([]);
    expect(buildOptimizationImpactData([zeroWl])).toEqual([]);
  });

  it('aggregates only applied compatible optimization levers without double-counting', () => {
    const wl = createWorkloadResult({
      workloadId: 'wl-2',
      workloadName: 'Nightly Summarizer',
      baselineMonthlyCostUsd: 95,
      optimizedMonthlyCostUsd: 11.5,
      monthlySavingsUsd: 83.5,
      optimizationSteps: [
        {
          lever: 'model_downgrade',
          label: 'Model Downgrade',
          status: 'applied',
          costBeforeUsd: 95,
          costAfterUsd: 23,
          incrementalSavingsUsd: 72,
          reason: 'Switched to Gemini 2.5 Flash-Lite.',
          assumptions: [],
        },
        {
          lever: 'prompt_caching',
          label: 'Prompt Caching',
          status: 'applied',
          costBeforeUsd: 23,
          costAfterUsd: 16.25,
          incrementalSavingsUsd: 6.75,
          reason: 'Applied caching.',
          assumptions: [],
        },
        {
          lever: 'batch_processing',
          label: 'Batch Processing',
          status: 'applied',
          costBeforeUsd: 16.25,
          costAfterUsd: 11.5,
          incrementalSavingsUsd: 4.75,
          reason: 'Applied batch.',
          assumptions: [],
        },
        {
          lever: 'committed_capacity',
          label: 'Committed Capacity',
          status: 'unavailable',
          costBeforeUsd: 11.5,
          costAfterUsd: 11.5,
          incrementalSavingsUsd: 0,
          reason: 'Unavailable.',
          assumptions: [],
        },
      ],
    });

    const impact = buildOptimizationImpactData([wl]);
    expect(impact).toHaveLength(3);
    expect(impact[0].lever).toBe('model_downgrade');
    expect(impact[0].savingsUsd).toBe(72);
    const sum = impact.reduce((acc, item) => acc + item.savingsUsd, 0);
    expect(sum).toBe(83.5);
  });
});
