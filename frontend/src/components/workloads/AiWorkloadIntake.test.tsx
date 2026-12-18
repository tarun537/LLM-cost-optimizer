import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders } from 'axios';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiWorkloadIntake } from '@/components/workloads/AiWorkloadIntake';
import { WorkloadProvider } from '@/features/workloads/WorkloadContext';
import { WorkloadsPage } from '@/pages/WorkloadsPage';
import * as aiIntakeService from '@/services/aiIntakeService';
import type { ExtractedWorkloadData } from '@/types/aiIntake';

const sampleExtraction: ExtractedWorkloadData = {
  workload: {
    name: 'Customer Support',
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
  confidence: 0.92,
  missingFields: ['notes'],
  uncertainFields: ['batchEligible'],
  clarificationQuestions: ['Can any of these support queries run asynchronously in batches?'],
};

describe('AiWorkloadIntake & WorkloadsPage AI integration', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the AI extraction form and validates short input client-side', async () => {
    const user = userEvent.setup();
    render(<AiWorkloadIntake onAddWorkload={vi.fn()} />);

    expect(screen.getByLabelText(/describe your workload/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /extract workload with ai/i })).toBeTruthy();

    await user.type(screen.getByLabelText(/describe your workload/i), 'too short');
    await user.click(screen.getByRole('button', { name: /extract workload with ai/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/at least 10 characters/i);
  });

  it('shows loading state while extraction runs', async () => {
    const user = userEvent.setup();
    let resolvePromise!: (value: ExtractedWorkloadData) => void;
    const pendingPromise = new Promise<ExtractedWorkloadData>((resolve) => {
      resolvePromise = resolve;
    });

    vi.spyOn(aiIntakeService, 'extractWorkloadWithAi').mockReturnValueOnce(pendingPromise);

    render(<AiWorkloadIntake onAddWorkload={vi.fn()} />);

    await user.type(
      screen.getByLabelText(/describe your workload/i),
      'We process 200,000 customer support tickets every month using GPT-4o.',
    );
    await user.click(screen.getByRole('button', { name: /extract workload with ai/i }));

    const loadingButton = screen.getByRole('button', {
      name: /extracting workload/i,
    }) as HTMLButtonElement;
    expect(loadingButton.disabled).toBe(true);

    resolvePromise(sampleExtraction);
    expect(await screen.findByText(/review extracted workload draft/i)).toBeTruthy();
  });

  it('displays provider and budget errors safely', async () => {
    const user = userEvent.setup();
    const budgetError = new AxiosError(
      'Request failed with status code 429',
      'ERR_BAD_REQUEST',
      undefined,
      undefined,
      {
        status: 429,
        statusText: 'Too Many Requests',
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: {
          success: false,
          error: {
            code: 'AI_DAILY_BUDGET_EXCEEDED',
            message: 'Daily cap reached',
          },
        },
      },
    );

    vi.spyOn(aiIntakeService, 'extractWorkloadWithAi').mockRejectedValueOnce(budgetError);

    render(<AiWorkloadIntake onAddWorkload={vi.fn()} />);

    await user.type(
      screen.getByLabelText(/describe your workload/i),
      'We process 200,000 customer support tickets every month using GPT-4o.',
    );
    await user.click(screen.getByRole('button', { name: /extract workload with ai/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/daily ai extraction budget/i);
  });

  it('shows editable draft, requires user confirmation before adding, and supports editing fields', async () => {
    const user = userEvent.setup();
    vi.spyOn(aiIntakeService, 'extractWorkloadWithAi').mockResolvedValueOnce(sampleExtraction);

    render(
      <MemoryRouter>
        <WorkloadProvider>
          <WorkloadsPage />
        </WorkloadProvider>
      </MemoryRouter>,
    );

    await user.type(
      screen.getByLabelText(/describe your workload/i),
      'We receive around 200,000 customer support requests each month using GPT-4o.',
    );
    await user.click(screen.getByRole('button', { name: /extract workload with ai/i }));

    // Editable draft is shown with metadata
    expect(await screen.findByText(/extraction confidence: 92%/i)).toBeTruthy();
    expect(
      screen.getByText(/can any of these support queries run asynchronously in batches\?/i),
    ).toBeTruthy();

    // User confirmation is required: workload is NOT added yet
    expect(screen.getByText(/total workloads:/i).textContent).toContain('0');

    // User edits the extracted workload name before confirming
    const nameInput = screen.getByLabelText(/workload name/i);
    expect((nameInput as HTMLInputElement).value).toBe('Customer Support');
    await user.clear(nameInput);
    await user.type(nameInput, 'Tier-1 Support Triage');

    // Click Add Workload inside the AI review form
    const aiForm = nameInput.closest('form');
    expect(aiForm).not.toBeNull();
    await user.click(within(aiForm!).getByRole('button', { name: /^add workload$/i }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Tier-1 Support Triage' })).toBeTruthy();
    });
    expect(screen.getByText(/total workloads:/i).textContent).toContain('1');
  });

  it('preserves manual workload entry alongside AI intake', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <WorkloadProvider>
          <WorkloadsPage />
        </WorkloadProvider>
      </MemoryRouter>,
    );

    await user.click(screen.getAllByRole('button', { name: /^add workload$/i })[0]);
    await user.type(screen.getByLabelText(/workload name/i), 'Manual Pipeline');
    await user.type(screen.getByLabelText(/model name/i), 'claude-3-7-sonnet');
    await user.click(screen.getByRole('button', { name: /save workload/i }));

    expect(await screen.findByRole('heading', { name: 'Manual Pipeline' })).toBeTruthy();
    expect(screen.getByText(/total workloads:/i).textContent).toContain('1');
  });
});
