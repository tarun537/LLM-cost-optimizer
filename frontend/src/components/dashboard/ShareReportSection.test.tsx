import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShareReportSection } from '@/components/dashboard/ShareReportSection';
import * as reportService from '@/services/reportService';

describe('ShareReportSection', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('disables sharing when analysisId or ownerToken is unavailable', () => {
    render(<ShareReportSection />);
    const button = screen.getByRole('button', { name: /share report/i }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(
      screen.getByText(/public report sharing requires a persisted backend analysis session/i),
    ).toBeTruthy();
  });

  it('requires explicit confirmation, generates a link, copies it, revokes it, and supports creating a replacement link', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const createSpy = vi
      .spyOn(reportService, 'createShareReportLink')
      .mockResolvedValueOnce({
        reportId: 'rep-1',
        shareToken: 'opaque-token-1',
        shareUrl: 'http://localhost:5173/report/opaque-token-1',
        expiresAt: '2027-01-17T00:00:00.000Z',
        createdAt: '2026-12-18T00:00:00.000Z',
      })
      .mockResolvedValueOnce({
        reportId: 'rep-2',
        shareToken: 'opaque-token-2',
        shareUrl: 'http://localhost:5173/report/opaque-token-2',
        expiresAt: '2027-01-17T00:00:00.000Z',
        createdAt: '2026-12-18T00:05:00.000Z',
      });

    const revokeSpy = vi.spyOn(reportService, 'revokeShareReportLink').mockResolvedValueOnce({
      reportId: 'rep-1',
      status: 'revoked',
      revokedAt: '2026-12-18T00:02:00.000Z',
    });

    render(<ShareReportSection analysisId="analysis-123" ownerToken="owner-secret-token" />);

    await user.click(screen.getByRole('button', { name: /share report/i }));

    expect(screen.getByText(/public access warning/i)).toBeTruthy();
    const generateBtn = screen.getByRole('button', {
      name: /confirm & generate share link/i,
    }) as HTMLButtonElement;
    expect(generateBtn.disabled).toBe(true);

    await user.selectOptions(screen.getByLabelText(/link expiration/i), '7');
    await user.click(screen.getByRole('checkbox'));
    expect(generateBtn.disabled).toBe(false);

    await user.click(generateBtn);

    await waitFor(() => {
      expect(screen.getByDisplayValue('http://localhost:5173/report/opaque-token-1')).toBeTruthy();
    });

    expect(createSpy).toHaveBeenCalledWith({
      analysisId: 'analysis-123',
      ownerToken: 'owner-secret-token',
      confirmPublicShare: true,
      expiresInDays: 7,
    });

    await user.click(screen.getByRole('button', { name: /copy/i }));
    expect(writeText).toHaveBeenCalledWith('http://localhost:5173/report/opaque-token-1');

    await user.click(screen.getByRole('button', { name: /revoke link/i }));

    await waitFor(() => {
      expect(screen.getByText(/previous share link revoked/i)).toBeTruthy();
    });
    expect(revokeSpy).toHaveBeenCalledWith({
      reportId: 'rep-1',
      ownerToken: 'owner-secret-token',
    });

    // Replacement link creation
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /confirm & generate share link/i }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('http://localhost:5173/report/opaque-token-2')).toBeTruthy();
    });
    expect(createSpy).toHaveBeenCalledTimes(2);
  });
});
