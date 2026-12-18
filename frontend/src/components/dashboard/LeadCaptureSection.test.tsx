import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LeadCaptureSection } from '@/components/dashboard/LeadCaptureSection';
import * as leadService from '@/services/leadService';

describe('LeadCaptureSection', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates required fields, email format, HTML characters, and required consent', async () => {
    const user = userEvent.setup();
    const submitSpy = vi.spyOn(leadService, 'submitLeadInquiry');

    render(<LeadCaptureSection />);

    // Consent checkbox must start unchecked
    const consentCheckbox = screen.getByRole('checkbox') as HTMLInputElement;
    expect(consentCheckbox.checked).toBe(false);

    await user.click(screen.getByRole('button', { name: /request cost optimization follow-up/i }));

    expect(await screen.findByText(/full name must be at least 2 characters/i)).toBeTruthy();
    expect(screen.getByText(/please enter a valid work email address/i)).toBeTruthy();
    expect(screen.getByText(/company name must be at least 2 characters/i)).toBeTruthy();
    expect(
      screen.getByText(/you must agree to be contacted before submitting this inquiry/i),
    ).toBeTruthy();
    expect(submitSpy).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/full name/i), 'Alice');
    await user.type(screen.getByLabelText(/^work email/i), 'bad-email');
    await user.type(screen.getByLabelText(/company name/i), '<script>');
    await user.click(screen.getByRole('button', { name: /request cost optimization follow-up/i }));

    expect(await screen.findByText(/please enter a valid work email address/i)).toBeTruthy();
    expect(screen.getByText(/company name cannot contain html angle brackets/i)).toBeTruthy();
    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('shows loading state, prevents repeated clicks, and renders success state', async () => {
    const user = userEvent.setup();
    let resolveFn!: (value: {
      message: string;
      data: {
        received: boolean;
        duplicate: boolean;
        emailStatus: 'sent';
        emailNote: string;
      };
    }) => void;
    const pending = new Promise<{
      message: string;
      data: {
        received: boolean;
        duplicate: boolean;
        emailStatus: 'sent';
        emailNote: string;
      };
    }>((resolve) => {
      resolveFn = resolve;
    });

    const submitSpy = vi.spyOn(leadService, 'submitLeadInquiry').mockReturnValueOnce(pending);

    render(<LeadCaptureSection />);

    await user.type(screen.getByLabelText(/full name/i), 'Alice Rivera');
    await user.type(screen.getByLabelText(/^work email/i), 'alice@acme.com');
    await user.type(screen.getByLabelText(/company name/i), 'Acme Corp');
    await user.type(screen.getByLabelText(/job title/i), 'CTO');
    await user.click(screen.getByRole('checkbox'));

    const submitBtn = screen.getByRole('button', { name: /request cost optimization follow-up/i });
    await user.click(submitBtn);
    await user.click(submitBtn);

    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/submitting inquiry/i)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /submitting inquiry/i }).hasAttribute('disabled'),
    ).toBe(true);

    resolveFn({
      message: 'Thank you. Your inquiry has been received.',
      data: {
        received: true,
        duplicate: false,
        emailStatus: 'sent',
        emailNote: 'A confirmation email has been sent to your work email.',
      },
    });

    await waitFor(() => {
      expect(screen.getByText(/thank you\. your inquiry has been received\./i)).toBeTruthy();
      expect(
        screen.getByText(/a confirmation email has been sent to your work email\./i),
      ).toBeTruthy();
    });
  });

  it('displays API failure state safely when submission is rate-limited or fails', async () => {
    const user = userEvent.setup();
    const rateLimitError = new AxiosError(
      'Too Many Requests',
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
            code: 'LEADS_RATE_LIMIT_EXCEEDED',
            message: 'Too many lead submissions from this IP address. Please wait and try again.',
          },
        },
      },
    );

    vi.spyOn(leadService, 'submitLeadInquiry').mockRejectedValueOnce(rateLimitError);

    render(<LeadCaptureSection />);

    await user.type(screen.getByLabelText(/full name/i), 'Alice Rivera');
    await user.type(screen.getByLabelText(/^work email/i), 'alice@acme.com');
    await user.type(screen.getByLabelText(/company name/i), 'Acme Corp');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /request cost optimization follow-up/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/too many lead submissions/i);
  });

  it('displays non-misleading warning confirmation when email delivery is on cooldown or failed', async () => {
    const user = userEvent.setup();
    vi.spyOn(leadService, 'submitLeadInquiry').mockResolvedValueOnce({
      message: 'Your inquiry is saved. Email delivery will be retried when available.',
      data: {
        received: true,
        duplicate: true,
        retryAttempted: false,
        retryUnavailableReason: 'cooldown_active',
        emailStatus: 'failed',
        emailNote: 'No duplicate record was created.',
      },
    });

    render(<LeadCaptureSection />);

    await user.type(screen.getByLabelText(/full name/i), 'Alice Rivera');
    await user.type(screen.getByLabelText(/^work email/i), 'alice@acme.com');
    await user.type(screen.getByLabelText(/company name/i), 'Acme Corp');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: /request cost optimization follow-up/i }));

    const statusBanner = await screen.findByRole('status');
    expect(statusBanner.textContent).toMatch(/email delivery will be retried when available/i);
    expect(statusBanner.className).toContain('bg-amber-50');
  });
});
