import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WorkloadProvider } from '@/features/workloads/WorkloadContext';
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
    optimizedMonthlyCostUsd: 35,
    monthlySavingsUsd: 965,
    annualSavingsUsd: 11580,
    savingsPercentage: 96.5,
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
      optimizedMonthlyCostUsd: 35,
      monthlySavingsUsd: 965,
      annualSavingsUsd: 11580,
      savingsPercentage: 96.5,
      optimizationSteps: [
        {
          lever: 'model_downgrade',
          label: 'Model Downgrade',
          status: 'applied',
          costBeforeUsd: 1000,
          costAfterUsd: 60,
          incrementalSavingsUsd: 940,
          reason: 'Switched to GPT-4o mini.',
          assumptions: ['Requires evaluation.'],
        },
      ],
      appliedLevers: ['model_downgrade'],
      skippedLevers: [],
      alternatives: [
        {
          provider: 'openai',
          modelId: 'gpt-4o-mini',
          displayName: 'GPT-4o mini',
          inputUsdPerMillionTokens: 0.15,
          outputUsdPerMillionTokens: 0.6,
          estimatedMonthlyCostUsd: 60,
          estimatedMonthlySavingsUsd: 940,
          savingsPercentage: 94,
          qualitySuitability: 'uncertain_needs_eval',
          compatibility: {
            qualitySupported: true,
            latencySupported: true,
            contextWindowSupported: true,
          },
          tradeoffs: ['Lower capability tier'],
          sourceUrl: 'https://openai.com/api/pricing/',
          lastVerifiedDate: '2026-12-18',
        },
      ],
    },
  ],
};

function renderReviewPage() {
  return render(
    <MemoryRouter>
      <WorkloadProvider>
        <WorkloadReviewPage />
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
      expect(screen.getByText(/deterministic cost analysis summary/i)).toBeTruthy();
    });

    expect(analyzeSpy).toHaveBeenCalledWith([sampleWorkload]);
    expect(screen.getByText('$1,000.00')).toBeTruthy();
    expect(screen.getByText('$35.00')).toBeTruthy();
    expect(screen.getByText('$11,580.00')).toBeTruthy();
    expect(screen.getByText(/96\.5% potential savings/i)).toBeTruthy();
    expect(screen.getByText('GPT-4o mini')).toBeTruthy();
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
