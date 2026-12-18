import { render, screen, waitFor } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PublicReportPage } from '@/pages/PublicReportPage';
import * as reportService from '@/services/reportService';
import type { PublicReportDto } from '@/types/report';

const samplePublicReport: PublicReportDto = {
  reportTitle: 'LLM Cost Optimization Report',
  generatedAt: '2026-12-18T10:00:00.000Z',
  expiresAt: '2027-01-17T10:00:00.000Z',
  estimateDisclaimer:
    'Costs and savings are estimates based on submitted workload assumptions and verified provider pricing, not guaranteed outcomes.',
  conditionalDisclaimer:
    'Conditional model alternatives require quality and latency evaluation before adoption and are excluded from primary validated savings.',
  summary: {
    workloadCount: 1,
    baselineMonthlyCostUsd: 2070,
    optimizedMonthlyCostUsd: 1665,
    monthlySavingsUsd: 405,
    annualSavingsUsd: 4860,
    savingsPercentage: 19.57,
    potentialAdditionalMonthlySavingsUsd: 1135.8,
    potentialAdditionalAnnualSavingsUsd: 13629.6,
    potentialCombinedMonthlyCostUsd: 529.2,
    potentialCombinedSavingsPercentage: 74.43,
  },
  workloads: [
    {
      label: 'Workload 1',
      taskType: 'customer_support',
      currentProvider: 'openai',
      currentModelName: 'gpt-4o',
      monthlyRequests: 120000,
      baselineMonthlyCostUsd: 2070,
      optimizedMonthlyCostUsd: 1665,
      monthlySavingsUsd: 405,
      savingsPercentage: 19.57,
      appliedStrategies: [
        {
          label: 'Prompt Caching',
          incrementalSavingsUsd: 405,
        },
      ],
      conditionalEvaluation: {
        requiresEvaluation: true,
        potentialAdditionalMonthlySavingsUsd: 1135.8,
      },
    },
  ],
};

function renderAtToken(token: string) {
  return render(
    <MemoryRouter initialEntries={[`/report/${token}`]}>
      <Routes>
        <Route path="/report/:token" element={<PublicReportPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PublicReportPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders loading state then sanitized public report with separated conditional savings and noindex metadata', async () => {
    vi.spyOn(reportService, 'fetchPublicReport').mockResolvedValueOnce(samplePublicReport);

    renderAtToken('valid-share-token');

    expect(screen.getByText(/loading public optimization report/i)).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText('LLM Cost Optimization Report')).toBeTruthy();
    });

    expect(screen.getByText('$2,070.00')).toBeTruthy();
    expect(screen.getByText('$1,665.00')).toBeTruthy();
    expect(screen.getByText('$405.00')).toBeTruthy();
    expect(screen.getByText('Workload 1')).toBeTruthy();
    expect(
      screen.getByText(/conditional savings \(requires quality & latency evaluation\)/i),
    ).toBeTruthy();
    expect(screen.getByText('+$1,135.80')).toBeTruthy();
    expect(screen.getByText('$529.20')).toBeTruthy();

    const robotsMeta = document.querySelector('meta[name="robots"]');
    expect(robotsMeta?.getAttribute('content')).toBe('noindex, nofollow');
    const referrerMeta = document.querySelector('meta[name="referrer"]');
    expect(referrerMeta?.getAttribute('content')).toBe('no-referrer');
  });

  it('renders an unavailable state for revoked, expired, or invalid links', async () => {
    const axios404 = new AxiosError('Not Found', 'ERR_BAD_REQUEST', undefined, undefined, {
      status: 404,
      statusText: 'Not Found',
      headers: new AxiosHeaders(),
      config: { headers: new AxiosHeaders() },
      data: {
        error: {
          message: 'This shared report is unavailable, expired, or has been revoked.',
        },
      },
    });
    vi.spyOn(reportService, 'fetchPublicReport').mockRejectedValueOnce(axios404);

    renderAtToken('revoked-or-expired-token');

    await waitFor(() => {
      expect(screen.getByText('Report Unavailable')).toBeTruthy();
    });

    expect(
      screen.getByText(/this shared report is unavailable, expired, or has been revoked/i),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: /analyze your own workloads/i })).toBeTruthy();
  });
});
