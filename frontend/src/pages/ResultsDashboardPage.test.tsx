import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorkloadProvider } from '@/features/workloads/WorkloadContext';
import { ResultsDashboardPage } from '@/pages/ResultsDashboardPage';
import { WorkloadReviewPage } from '@/pages/WorkloadReviewPage';
import * as costEngineService from '@/services/costEngineService';
import { loadStoredWorkloads, saveStoredWorkloads } from '@/services/workloadStorage';
import type { CostAnalysisSummary } from '@/types/costEngine';
import type { Workload } from '@/types/workload';

const twoWorkloads: Workload[] = [
  {
    id: 'wl-support',
    name: 'Support',
    taskType: 'customer_support',
    provider: 'openai',
    modelName: 'gpt-4o',
    monthlyRequests: 200000,
    averageInputTokens: 1500,
    averageOutputTokens: 300,
    cacheableInputPercentage: 40,
    batchEligible: false,
    qualityRequirement: 'high',
    latencyRequirement: 'under_2s',
    notes: '',
  },
  {
    id: 'wl-nightly',
    name: 'Nightly Summarizer',
    taskType: 'summarization',
    provider: 'google',
    modelName: 'gemini-3.5-flash-lite',
    monthlyRequests: 50000,
    averageInputTokens: 3000,
    averageOutputTokens: 400,
    cacheableInputPercentage: 50,
    batchEligible: true,
    qualityRequirement: 'medium',
    latencyRequirement: 'flexible',
    notes: '',
  },
];

const referenceAnalysis: CostAnalysisSummary = {
  currency: 'USD',
  pricingBasis: 'official_verified_registry',
  suitabilityDisclaimer:
    'Model quality and latency compatibility classifications are deterministic estimates—not empirical guarantees.',
  calculationSequence: [
    'model_downgrade',
    'model_routing',
    'prompt_caching',
    'batch_processing',
    'committed_capacity',
  ],
  doubleCountingGuards: [
    'Conditional alternatives are excluded from primary optimized spend.',
    'Batch replaces prompt caching when cheaper.',
  ],
  totals: {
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
  },
  workloads: [
    {
      workloadId: 'wl-support',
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
      optimizationSteps: [
        {
          lever: 'model_downgrade',
          label: 'Model Downgrade',
          status: 'skipped',
          costBeforeUsd: 1350,
          costAfterUsd: 1350,
          incrementalSavingsUsd: 0,
          reason: 'No verified same-provider/same-tier downgrade available.',
          assumptions: [],
        },
        {
          lever: 'prompt_caching',
          label: 'Prompt Caching',
          status: 'skipped',
          costBeforeUsd: 1350,
          costAfterUsd: 1350,
          incrementalSavingsUsd: 0,
          reason: 'Cacheable prefix (600 tokens/req) is below the 1,024 token threshold.',
          assumptions: [],
        },
      ],
      appliedLevers: [],
      skippedLevers: [
        {
          lever: 'model_downgrade',
          status: 'skipped',
          reason: 'No verified same-provider/same-tier downgrade available.',
        },
      ],
      alternatives: [],
      alternativeGroups: {
        compatible: [],
        conditional: [
          {
            provider: 'anthropic',
            modelId: 'claude-haiku-5-5',
            displayName: 'Claude Haiku 5.5',
            inputUsdPerMillionTokens: 0.1,
            outputUsdPerMillionTokens: 0.5,
            estimatedMonthlyCostUsd: 60,
            estimatedMonthlySavingsUsd: 1290,
            savingsPercentage: 95.56,
            qualitySuitability: 'uncertain_needs_eval',
            recommendationCategory: 'conditional',
            compatibility: {
              qualitySupported: true,
              latencySupported: true,
              contextWindowSupported: true,
              outputLimitSupported: true,
              isEstimateOnly: true,
            },
            suitabilityNote: 'Estimate only: cross-provider/tier switch requires evaluation.',
            tradeoffs: ['Cross-provider switch'],
            sourceUrl: 'https://www.anthropic.com/pricing',
            lastVerifiedDate: '2026-12-18',
          },
        ],
        incompatible: [
          {
            provider: 'openai',
            modelId: 'gpt-4o-mini',
            displayName: 'GPT-4o mini',
            status: 'deprecated',
            compatibility: {
              qualitySupported: true,
              latencySupported: true,
              contextWindowSupported: true,
              outputLimitSupported: true,
              activeModel: false,
            },
            reasons: ['Scheduled API shutdown 2027-01-14; excluded from recommendations.'],
          },
        ],
      },
      conditionalEvaluation: {
        bestCandidate: null,
        potentialAdditionalMonthlySavingsUsd: 1290,
        potentialAdditionalAnnualSavingsUsd: 15480,
        potentialOptimizedMonthlyCostWithEvalUsd: 60,
        requiresEvaluation: true,
        note: 'Evaluate Claude Haiku 5.5 before switching.',
      },
    },
    {
      workloadId: 'wl-nightly',
      workloadName: 'Nightly Summarizer',
      taskType: 'summarization',
      currentModel: {
        provider: 'google',
        modelId: 'gemini-3.5-flash-lite',
        displayName: 'Gemini 3.5 Flash-Lite',
        inputUsdPerMillionTokens: 0.3,
        outputUsdPerMillionTokens: 2.5,
        sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
        lastVerifiedDate: '2026-12-17',
      },
      usageSummary: {
        monthlyRequests: 50000,
        monthlyInputTokens: 150000000,
        monthlyOutputTokens: 20000000,
      },
      baselineMonthlyCostUsd: 95,
      baselineInputCostUsd: 45,
      baselineOutputCostUsd: 50,
      optimizedMonthlyCostUsd: 11.5,
      monthlySavingsUsd: 83.5,
      annualSavingsUsd: 1002,
      savingsPercentage: 87.89,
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
          reason: 'Applied cached-input rate.',
          assumptions: [],
        },
        {
          lever: 'batch_processing',
          label: 'Batch Processing',
          status: 'applied',
          costBeforeUsd: 16.25,
          costAfterUsd: 11.5,
          incrementalSavingsUsd: 4.75,
          reason: 'Applied Batch API rate.',
          assumptions: ['24h turnaround'],
        },
      ],
      appliedLevers: ['model_downgrade', 'prompt_caching', 'batch_processing'],
      skippedLevers: [],
      alternatives: [],
      alternativeGroups: {
        compatible: [
          {
            provider: 'google',
            modelId: 'gemini-2.5-flash-lite',
            displayName: 'Gemini 2.5 Flash-Lite',
            inputUsdPerMillionTokens: 0.1,
            outputUsdPerMillionTokens: 0.4,
            estimatedMonthlyCostUsd: 23,
            estimatedMonthlySavingsUsd: 72,
            savingsPercentage: 75.79,
            qualitySuitability: 'verified_compatible',
            recommendationCategory: 'compatible',
            compatibility: {
              qualitySupported: true,
              latencySupported: true,
              contextWindowSupported: true,
              outputLimitSupported: true,
              isEstimateOnly: true,
            },
            suitabilityNote: 'Estimate: same provider and capability tier.',
            tradeoffs: [],
            sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing',
            lastVerifiedDate: '2026-12-18',
          },
        ],
        conditional: [],
        incompatible: [],
      },
      conditionalEvaluation: {
        bestCandidate: null,
        potentialAdditionalMonthlySavingsUsd: 0,
        potentialAdditionalAnnualSavingsUsd: 0,
        potentialOptimizedMonthlyCostWithEvalUsd: 11.5,
        requiresEvaluation: false,
        note: 'No additional savings beyond compatible optimizations.',
      },
    },
  ],
};

function renderFlow(initialRoute = '/workloads/review') {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <WorkloadProvider>
        <Routes>
          <Route path="/workloads/review" element={<WorkloadReviewPage />} />
          <Route path="/results" element={<ResultsDashboardPage />} />
        </Routes>
      </WorkloadProvider>
    </MemoryRouter>,
  );
}

describe('ResultsDashboardPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays baseline spend, compatible optimized spend, validated savings, and separated conditional savings', async () => {
    const user = userEvent.setup();
    saveStoredWorkloads(twoWorkloads);
    vi.spyOn(costEngineService, 'analyzeWorkloadsCost').mockResolvedValueOnce(referenceAnalysis);

    renderFlow('/workloads/review');
    await user.click(screen.getByRole('button', { name: /run cost analysis/i }));

    expect(
      await screen.findByRole(
        'heading',
        { name: /cost analysis results dashboard/i },
        { timeout: 4000 },
      ),
    ).toBeTruthy();

    // Primary financial summary shows validated compatible figures ($83.50/mo, NOT $1,373.50)
    expect(screen.getAllByText('$1,445.00').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('$1,361.50').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('$83.50').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('$1,002.00')).toBeTruthy();
    expect(screen.getByText('5.78%')).toBeTruthy();

    // Conditional savings displayed separately in amber section
    expect(screen.getByText('+$1,290.00')).toBeTruthy();
    expect(screen.getByText('+$15,480.00')).toBeTruthy();
    expect(screen.getByText('$71.50')).toBeTruthy();
    expect(screen.getByText('95.05%')).toBeTruthy();
    expect(screen.queryByText('$1,373.50')).toBeNull();

    // Multi-workload breakdown & compatibility statuses
    expect(screen.getByText('Customer support')).toBeTruthy();
    expect(screen.getByText('Summarization')).toBeTruthy();
    expect(screen.getByText('No compatible savings ($0.00)')).toBeTruthy();
    expect(screen.getByText('Compatible')).toBeTruthy();
    expect(screen.getByText('Conditional — Needs Eval')).toBeTruthy();
    expect(screen.getByText(/incompatible alternatives \(1 excluded/i)).toBeTruthy();
  });

  it('shows loading state and prevents duplicate submissions while analysis is running', async () => {
    const user = userEvent.setup();
    saveStoredWorkloads(twoWorkloads);

    let resolvePromise!: (value: CostAnalysisSummary) => void;
    const pending = new Promise<CostAnalysisSummary>((resolve) => {
      resolvePromise = resolve;
    });
    const analyzeSpy = vi
      .spyOn(costEngineService, 'analyzeWorkloadsCost')
      .mockReturnValueOnce(pending);

    renderFlow('/results');

    const runBtn = screen.getByRole('button', { name: /run cost analysis/i });
    await user.click(runBtn);

    expect(screen.getByText(/running analysis/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /running analysis/i }).hasAttribute('disabled')).toBe(
      true,
    );
    expect(analyzeSpy).toHaveBeenCalledTimes(1);

    resolvePromise(referenceAnalysis);
    expect((await screen.findAllByText('$1,445.00')).length).toBeGreaterThanOrEqual(1);
  });

  it('displays API error state safely when analysis fails', async () => {
    const user = userEvent.setup();
    saveStoredWorkloads(twoWorkloads);

    const apiError = new AxiosError('Bad Gateway', 'ERR_BAD_RESPONSE', undefined, undefined, {
      status: 502,
      statusText: 'Bad Gateway',
      headers: {},
      config: { headers: new AxiosHeaders() },
      data: {
        success: false,
        error: { code: 'ENGINE_ERROR', message: 'Backend cost engine temporarily unavailable.' },
      },
    });
    vi.spyOn(costEngineService, 'analyzeWorkloadsCost').mockRejectedValueOnce(apiError);

    renderFlow('/results');
    await user.click(screen.getByRole('button', { name: /run cost analysis/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/backend cost engine temporarily unavailable/i);
  });

  it('renders empty chart states when spend and applied savings are zero', async () => {
    const user = userEvent.setup();
    saveStoredWorkloads([twoWorkloads[0]]);

    const zeroSummary: CostAnalysisSummary = {
      ...referenceAnalysis,
      totals: {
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
      },
      workloads: [
        {
          ...referenceAnalysis.workloads[0],
          baselineMonthlyCostUsd: 0,
          optimizedMonthlyCostUsd: 0,
          conditionalEvaluation: {
            ...referenceAnalysis.workloads[0].conditionalEvaluation,
            requiresEvaluation: false,
            potentialAdditionalMonthlySavingsUsd: 0,
          },
        },
      ],
    };

    vi.spyOn(costEngineService, 'analyzeWorkloadsCost').mockResolvedValueOnce(zeroSummary);

    renderFlow('/results');
    await user.click(screen.getByRole('button', { name: /run cost analysis/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/insufficient spend data to display monthly cost comparison/i),
      ).toBeTruthy();
      expect(screen.getByText(/no positive-spend workloads available to chart/i)).toBeTruthy();
      expect(
        screen.getByText(/no compatible optimization strategies produced savings yet/i),
      ).toBeTruthy();
    });
  });

  it('re-runs analysis without losing saved workload data', async () => {
    const user = userEvent.setup();
    saveStoredWorkloads(twoWorkloads);
    const analyzeSpy = vi
      .spyOn(costEngineService, 'analyzeWorkloadsCost')
      .mockResolvedValue(referenceAnalysis);

    renderFlow('/results');
    await user.click(screen.getByRole('button', { name: /run cost analysis/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /run analysis again/i })).toBeTruthy();
    });

    await user.click(screen.getByRole('button', { name: /run analysis again/i }));
    await waitFor(() => {
      expect(analyzeSpy).toHaveBeenCalledTimes(2);
    });

    expect(loadStoredWorkloads().workloads).toHaveLength(2);
    expect(screen.getByRole('link', { name: /back to review/i }).getAttribute('href')).toBe(
      '/workloads/review',
    );
  });

  it('labels conditional alternatives that exceed compatible optimized spend with zero additional savings', async () => {
    const user = userEvent.setup();
    saveStoredWorkloads([twoWorkloads[0]]);

    const expensiveConditionalSummary: CostAnalysisSummary = {
      ...referenceAnalysis,
      totals: {
        ...referenceAnalysis.totals,
        workloadCount: 1,
        baselineMonthlyCostUsd: 2070,
        optimizedMonthlyCostUsd: 1665,
        monthlySavingsUsd: 405,
        annualSavingsUsd: 4860,
        savingsPercentage: 19.57,
        potentialAdditionalMonthlySavingsUsd: 0,
        potentialAdditionalAnnualSavingsUsd: 0,
        potentialCombinedMonthlyCostUsd: 1665,
        potentialCombinedSavingsPercentage: 19.57,
      },
      workloads: [
        {
          ...referenceAnalysis.workloads[0],
          baselineMonthlyCostUsd: 2070,
          optimizedMonthlyCostUsd: 1665,
          monthlySavingsUsd: 405,
          annualSavingsUsd: 4860,
          savingsPercentage: 19.57,
          alternativeGroups: {
            compatible: [],
            conditional: [
              {
                ...referenceAnalysis.workloads[0].alternativeGroups.conditional[0],
                provider: 'anthropic',
                modelId: 'claude-sonnet-5-5',
                displayName: 'Claude Sonnet 5.5',
                estimatedMonthlyCostUsd: 1800,
                estimatedMonthlySavingsUsd: 270,
                savingsPercentage: 13.04,
              },
            ],
            incompatible: [],
          },
          conditionalEvaluation: {
            bestCandidate: null,
            potentialAdditionalMonthlySavingsUsd: 0,
            potentialAdditionalAnnualSavingsUsd: 0,
            potentialOptimizedMonthlyCostWithEvalUsd: 1665,
            requiresEvaluation: false,
            note: 'No additional savings identified beyond validated compatible optimizations.',
          },
        },
      ],
    };

    vi.spyOn(costEngineService, 'analyzeWorkloadsCost').mockResolvedValueOnce(
      expensiveConditionalSummary,
    );

    renderFlow('/results');
    await user.click(screen.getByRole('button', { name: /run cost analysis/i }));

    await waitFor(() => {
      expect(screen.getByText('Claude Sonnet 5.5')).toBeTruthy();
      expect(
        screen.getByText(/exceeds compatible spend \(\$0\.00 additional savings\)/i),
      ).toBeTruthy();
    });
  });
});
