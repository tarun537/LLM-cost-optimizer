import { describe, expect, it, vi } from 'vitest';
import { sendLeadConfirmationEmail } from '../src/modules/email/email.service';
import { buildLeadConfirmationEmail, escapeHtml } from '../src/modules/email/email.templates';
import type { TransactionalEmailProvider } from '../src/modules/email/email.types';

describe('Transactional email templates & service', () => {
  it('escapes HTML in user-provided name and company and includes non-guarantee disclaimer', () => {
    const { subject, html, text } = buildLeadConfirmationEmail({
      toEmail: 'alice@acme.com',
      recipientName: '<script>alert(1)</script> Alice',
      companyName: 'Acme "Corp" & <Partners>',
      analysisSummary: {
        workloadCount: 2,
        baselineMonthlyCostUsd: 1445,
        optimizedMonthlyCostUsd: 1361.5,
        monthlySavingsUsd: 83.5,
      },
    });

    expect(subject).toMatch(/meterline/i);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; Alice');
    expect(html).toContain('Acme &quot;Corp&quot; &amp; &lt;Partners&gt;');
    expect(html).toContain('$1,445.00');
    expect(html).toContain('$1,361.50');
    expect(html).toContain('$83.50');
    expect(html).toMatch(/not guaranteed savings/i);
    expect(text).toContain('Meterline');
    expect(text).toMatch(/not guaranteed savings/i);
    expect(escapeHtml("a'b")).toBe('a&#39;b');
  });

  it('retries once on retryable provider failure and succeeds when second attempt works', async () => {
    const sendMock = vi
      .fn<TransactionalEmailProvider['send']>()
      .mockResolvedValueOnce({ ok: false, errorCode: 'EMAIL_TIMEOUT', retryable: true })
      .mockResolvedValueOnce({ ok: true, messageId: 'msg-123' });

    const result = await sendLeadConfirmationEmail(
      {
        toEmail: 'alice@acme.com',
        recipientName: 'Alice',
        companyName: 'Acme',
      },
      {
        provider: { name: 'mock', send: sendMock },
        fromHeader: 'Meterline <noreply@example.com>',
        maxAttempts: 2,
      },
    );

    expect(sendMock).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ ok: true, messageId: 'msg-123', attempts: 2 });
  });

  it('does not immediately retry on ambiguous EMAIL_TIMEOUT by default', async () => {
    const sendMock = vi
      .fn<TransactionalEmailProvider['send']>()
      .mockResolvedValueOnce({ ok: false, errorCode: 'EMAIL_TIMEOUT', retryable: false });

    const result = await sendLeadConfirmationEmail(
      {
        toEmail: 'alice@acme.com',
        recipientName: 'Alice',
        companyName: 'Acme',
      },
      {
        provider: { name: 'mock', send: sendMock },
        fromHeader: 'Meterline <noreply@example.com>',
      },
    );

    expect(sendMock).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      ok: false,
      errorCode: 'EMAIL_TIMEOUT',
      retryable: false,
      attempts: 1,
    });
  });

  it('returns EMAIL_NOT_CONFIGURED safely when provider is null', async () => {
    const result = await sendLeadConfirmationEmail(
      {
        toEmail: 'alice@acme.com',
        recipientName: 'Alice',
        companyName: 'Acme',
      },
      { provider: null },
    );

    expect(result).toEqual({
      ok: false,
      errorCode: 'EMAIL_NOT_CONFIGURED',
      retryable: false,
      attempts: 0,
    });
  });
});
