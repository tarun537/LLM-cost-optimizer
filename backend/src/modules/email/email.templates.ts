import type { LeadConfirmationEmailParams } from './email.types';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatUsd(value: number): string {
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function buildLeadConfirmationEmail(params: LeadConfirmationEmailParams): {
  subject: string;
  html: string;
  text: string;
} {
  const safeName = escapeHtml(params.recipientName);
  const safeCompany = escapeHtml(params.companyName);
  const subject = 'We received your Meterline LLM Cost Analysis inquiry';

  const summary = params.analysisSummary;
  const hasSummary =
    summary &&
    typeof summary.baselineMonthlyCostUsd === 'number' &&
    typeof summary.optimizedMonthlyCostUsd === 'number' &&
    typeof summary.monthlySavingsUsd === 'number';

  const htmlSummary = hasSummary
    ? `
      <div style="margin: 16px 0; padding: 14px; border: 1px solid #e2e8f0; border-radius: 8px; background: #f8fafc;">
        <p style="margin: 0 0 8px; font-weight: 600; color: #0f172a;">Associated Analysis Summary</p>
        <ul style="margin: 0; padding-left: 18px; color: #334155;">
          ${
            typeof summary.workloadCount === 'number'
              ? `<li>Workloads analyzed: ${summary.workloadCount}</li>`
              : ''
          }
          <li>Baseline monthly spend: ${formatUsd(summary.baselineMonthlyCostUsd!)}</li>
          <li>Compatible optimized monthly spend: ${formatUsd(summary.optimizedMonthlyCostUsd!)}</li>
          <li>Estimated compatible monthly savings: ${formatUsd(summary.monthlySavingsUsd!)}</li>
        </ul>
      </div>
    `
    : '';

  const textSummary = hasSummary
    ? [
        '',
        'Associated Analysis Summary:',
        ...(typeof summary.workloadCount === 'number'
          ? [`- Workloads analyzed: ${summary.workloadCount}`]
          : []),
        `- Baseline monthly spend: ${formatUsd(summary.baselineMonthlyCostUsd!)}`,
        `- Compatible optimized monthly spend: ${formatUsd(summary.optimizedMonthlyCostUsd!)}`,
        `- Estimated compatible monthly savings: ${formatUsd(summary.monthlySavingsUsd!)}`,
        '',
      ].join('\n')
    : '';

  const html = `<!DOCTYPE html>
<html lang="en">
  <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #1e293b; line-height: 1.6; max-width: 600px; margin: 0 auto; padding: 24px;">
    <h2 style="margin-top: 0; color: #0f172a;">Thank you for contacting Meterline</h2>
    <p>Hi ${safeName},</p>
    <p>
      We have received your inquiry for <strong>${safeCompany}</strong> regarding LLM API cost optimization.
      Our team will review your request and follow up with next steps.
    </p>
    ${htmlSummary}
    <p style="font-size: 13px; color: #475569; border-left: 3px solid #cbd5e1; padding-left: 12px;">
      <strong>Note:</strong> Any displayed cost reductions are deterministic estimates based on your submitted workload
      assumptions and published provider pricing—not guaranteed savings. Cross-provider or lower-tier model alternatives
      require quality and latency evaluation before adoption.
    </p>
    <p style="margin-top: 24px;">
      Best regards,<br />
      <strong>Meterline</strong><br />
      <span style="font-size: 13px; color: #64748b;">LLM Cost Optimizer</span>
    </p>
  </body>
</html>`;

  const text = [
    `Hi ${params.recipientName},`,
    '',
    `Thank you for contacting Meterline. We have received your inquiry for ${params.companyName} regarding LLM API cost optimization.`,
    textSummary,
    'Note: Any displayed cost reductions are deterministic estimates based on your submitted workload assumptions and published provider pricing—not guaranteed savings. Cross-provider or lower-tier model alternatives require quality and latency evaluation before adoption.',
    '',
    'Best regards,',
    'Meterline — LLM Cost Optimizer',
  ].join('\n');

  return { subject, html, text };
}
