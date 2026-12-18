import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorkloadProvider } from '@/features/workloads/WorkloadContext';
import { ResultsDashboardPage } from '@/pages/ResultsDashboardPage';
import { WorkloadReviewPage } from '@/pages/WorkloadReviewPage';
import * as costEngineService from '@/services/costEngineService';
import { saveStoredWorkloads } from '@/services/workloadStorage';
import type { CostAnalysisSummary } from '@/types/costEngine';
import type { Workload } from '@/types/workload';

const sampleWorkload: Workload = {
  id: 'wl-review-1',
  name: 'Support Assistant',
  taskType: 'customer_support',
  provider: 'openai',
  modelName: 'gpt-4o',
  monthlyRequests: 100000,
  averageInputTokens: 2000,
  averageOutputTokens: 500,
  cacheableInputPercentage: 50,
  batchEligible: false,
  qualityRequirement: 'high',
  latencyRequirement: 'under_2s',
  notes: 'Customer support chat',
};

const mockAnalysisSummary: CostAnalysisSummary = {
  currency: 'USD',
  pricingBasis: 'official_verified_registry',
  suitabilityDisclaimer:
    'Model quality and latency compatibility classifications are estimates, not guarantees.',
  calculationSequence: [
    'model_downgrade',
    'model_routing',
    'prompt_caching',
    'batch_processing',
    'committed_capacity',
  ],
  doubleCountingGuards: ['Mutually exclusive request partitions'],
  totals: {
    workloadCount: 1,
    baselineMonthlyCostUsd: 1000,
    optimizedMonthlyCostUsd: 1000,
    monthlySavingsUsd: 0,
    annualSavingsUsd: 0,
    savingsPercentage: 0,
    potentialAdditionalMonthlySavingsUsd: 940,
    potentialAdditionalAnnualSavingsUsd: 11280,
    potentialCombinedMonthlyCostUsd: 60,
    potentialCombinedSavingsPercentage: 94,
  },
  workloads: [
    {
      workloadId: 'wl-review-1',
      workloadName: 'Support Assistant',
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
        monthlyRequests: 100000,
        monthlyInputTokens: 200000000,
        monthlyOutputTokens: 50000000,
      },
      baselineMonthlyCostUsd: 1000,
      baselineInputCostUsd: 500,
      baselineOutputCostUsd: 500,
      optimizedMonthlyCostUsd: 1000,
      monthlySavingsUsd: 0,
      annualSavingsUsd: 0,
      savingsPercentage: 0,
      optimizationSteps: [
        {
          lever: 'model_downgrade',
          label: 'Model Downgrade',
          status: 'skipped',
          costBeforeUsd: 1000,
          costAfterUsd: 1000,
          incrementalSavingsUsd: 0,
          reason: 'No verified same-provider/same-tier downgrade available.',
          assumptions: ['Quality and latency compatibility are estimates, not guarantees.'],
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
      alternatives: [
        {
          provider: 'anthropic',
          modelId: 'claude-haiku-5-5',
          displayName: 'Claude Haiku 5.5',
          inputUsdPerMillionTokens: 0.1,
          outputUsdPerMillionTokens: 0.5,
          estimatedMonthlyCostUsd: 60,
          estimatedMonthlySavingsUsd: 940,
          savingsPercentage: 94,
          qualitySuitability: 'uncertain_needs_eval',
          recommendationCategory: 'conditional',
          compatibility: {
            qualitySupported: true,
            latencySupported: true,
            contextWindowSupported: true,
            outputLimitSupported: true,
            isEstimateOnly: true,
          },
          suitabilityNote: 'Estimate only: cross-provider/tier requires evaluation.',
          tradeoffs: ['Lower capability tier'],
          sourceUrl: 'https://www.anthropic.com/pricing',
          lastVerifiedDate: '2026-12-18',
        },
      ],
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
            estimatedMonthlySavingsUsd: 940,
            savingsPercentage: 94,
            qualitySuitability: 'uncertain_needs_eval',
            recommendationCategory: 'conditional',
            compatibility: {
              qualitySupported: true,
              latencySupported: true,
              contextWindowSupported: true,
              outputLimitSupported: true,
              isEstimateOnly: true,
            },
            suitabilityNote: 'Estimate only: cross-provider/tier requires evaluation.',
            tradeoffs: ['Lower capability tier'],
            sourceUrl: 'https://www.anthropic.com/pricing',
            lastVerifiedDate: '2026-12-18',
          },
        ],
        incompatible: [],
      },
      conditionalEvaluation: {
        bestCandidate: null,
        potentialAdditionalMonthlySavingsUsd: 940,
        potentialAdditionalAnnualSavingsUsd: 11280,
        potentialOptimizedMonthlyCostWithEvalUsd: 60,
        requiresEvaluation: true,
        note: 'Evaluate Claude Haiku 5.5 quality before cutover.',
      },
    },
  ],
};

function renderReviewPage() {
  return render(
    <MemoryRouter initialEntries={['/workloads/review']}>
      <WorkloadProvider>
        <Routes>
          <Route path="/workloads/review" element={<WorkloadReviewPage />} />
          <Route path="/results" element={<ResultsDashboardPage />} />
        </Routes>
      </WorkloadProvider>
    </MemoryRouter>,
  );
}

describe('WorkloadReviewPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders empty state when no workloads have been saved', () => {
    renderReviewPage();

    expect(screen.getByText(/no workloads to review yet/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /go to workload entry/i }).getAttribute('href')).toBe(
      '/workloads',
    );
  });

  it('renders saved workload summaries and runs deterministic cost analysis via backend service', async () => {
    const user = userEvent.setup();
    saveStoredWorkloads([sampleWorkload]);
    const analyzeSpy = vi
      .spyOn(costEngineService, 'analyzeWorkloadsCost')
      .mockResolvedValueOnce(mockAnalysisSummary);

    renderReviewPage();

    expect(screen.getByRole('heading', { name: 'Support Assistant' })).toBeTruthy();
    expect(screen.getByText('gpt-4o')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /run cost analysis/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /cost analysis results dashboard/i }),
      ).toBeTruthy();
    });

    expect(analyzeSpy).toHaveBeenCalledWith([sampleWorkload]);
    expect(screen.getAllByText('$1,000.00').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText('$0.00').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/0% compatible estimated savings/i)).toBeTruthy();
    expect(screen.getAllByText(/\+\$940\.00/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Claude Haiku 5.5')).toBeTruthy();
  });

  it('displays clear unsupported-pricing errors returned by the backend', async () => {
    const user = userEvent.setup();
    saveStoredWorkloads([{ ...sampleWorkload, provider: 'other_self_hosted', modelName: 'local' }]);

    const unsupportedErr = new AxiosError(
      'Unprocessable Entity',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 422,
        statusText: 'Unprocessable Entity',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          success: false,
          error: {
            code: 'UNSUPPORTED_MODEL_PRICING',
            message: 'Self-hosted model "local" does not have verified public pricing.',
          },
        },
      },
    );

    vi.spyOn(costEngineService, 'analyzeWorkloadsCost').mockRejectedValueOnce(unsupportedErr);

    renderReviewPage();
    await user.click(screen.getByRole('button', { name: /run cost analysis/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/does not have verified public pricing/i);
  });
});
