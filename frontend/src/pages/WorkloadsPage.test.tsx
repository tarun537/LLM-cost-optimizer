import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { WorkloadProvider } from '@/features/workloads/WorkloadContext';
import { WorkloadsPage } from '@/pages/WorkloadsPage';
import { WORKLOAD_STORAGE_KEY } from '@/services/workloadStorage';

function renderWorkloadsPage() {
  return render(
    <MemoryRouter>
      <WorkloadProvider>
        <WorkloadsPage />
      </WorkloadProvider>
    </MemoryRouter>,
  );
}

describe('WorkloadsPage integration', () => {
  it('validates required fields, token counts, and cache percentage before adding a workload', async () => {
    const user = userEvent.setup();
    renderWorkloadsPage();

    await user.click(screen.getAllByRole('button', { name: /add workload/i })[0]);

    // Submit empty required fields
    await user.click(screen.getByRole('button', { name: /save workload/i }));

    expect(await screen.findByText(/workload name cannot be empty/i)).toBeTruthy();
    expect(screen.getByText(/model name cannot be empty/i)).toBeTruthy();

    // Enter invalid token count and cache percentage
    const inputTokens = screen.getByLabelText(/avg input tokens/i);
    await user.clear(inputTokens);
    await user.type(inputTokens, '-5');

    const cacheInput = screen.getByLabelText(/cacheable input/i);
    await user.clear(cacheInput);
    await user.type(cacheInput, '150');

    await user.click(screen.getByRole('button', { name: /save workload/i }));

    expect(await screen.findByText(/cannot be negative/i)).toBeTruthy();
    expect(screen.getByText(/between 0 and 100/i)).toBeTruthy();
  });

  it('adds, edits, duplicates, removes, and restores workloads via localStorage', async () => {
    const user = userEvent.setup();
    const { unmount } = renderWorkloadsPage();

    // Add a workload
    await user.click(screen.getAllByRole('button', { name: /add workload/i })[0]);
    await user.type(screen.getByLabelText(/workload name/i), 'Support Chat');
    await user.type(screen.getByLabelText(/model name/i), 'gpt-4o');
    await user.click(screen.getByRole('button', { name: /save workload/i }));

    expect(await screen.findByRole('heading', { name: 'Support Chat' })).toBeTruthy();
    expect(screen.getByText(/total workloads:/i).textContent).toContain('1');

    // Verify persisted in localStorage
    const storedRaw = window.localStorage.getItem(WORKLOAD_STORAGE_KEY);
    expect(storedRaw).toContain('Support Chat');

    // Edit the workload
    await user.click(screen.getByRole('button', { name: 'Edit Support Chat' }));
    const nameInput = screen.getByLabelText(/workload name/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'Enterprise Support Chat');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(await screen.findByRole('heading', { name: 'Enterprise Support Chat' })).toBeTruthy();

    // Duplicate the workload
    await user.click(screen.getByRole('button', { name: 'Duplicate Enterprise Support Chat' }));
    expect(
      await screen.findByRole('heading', { name: 'Enterprise Support Chat (Copy)' }),
    ).toBeTruthy();
    expect(screen.getByText(/total workloads:/i).textContent).toContain('2');

    // Simulate page refresh by unmounting and remounting
    unmount();
    renderWorkloadsPage();

    expect(screen.getByRole('heading', { name: 'Enterprise Support Chat' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Enterprise Support Chat (Copy)' })).toBeTruthy();

    // Remove duplicated workload via confirmation dialog
    await user.click(screen.getByRole('button', { name: 'Remove Enterprise Support Chat (Copy)' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /remove workload/i }));

    expect(screen.queryByRole('heading', { name: 'Enterprise Support Chat (Copy)' })).toBeNull();
    expect(screen.getByText(/total workloads:/i).textContent).toContain('1');
  });
});
