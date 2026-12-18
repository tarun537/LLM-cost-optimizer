import { Resvg } from '@resvg/resvg-js';
import { escapeHtml } from '../email/email.templates';
import type { PublicReportDto } from './reports.types';

function formatUsdSafe(value: number): string {
  const safe = Number.isFinite(value) && value >= 0 ? value : 0;
  return `$${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatPctSafe(value: number): string {
  const safe = Number.isFinite(value) && value >= 0 ? Math.min(100, value) : 0;
  return `${safe.toFixed(2).replace(/\.00$/, '')}%`;
}

/**
 * Generates a 1200x630 PNG social preview card strictly from sanitized PublicReportDto numbers.
 * Never renders user-supplied workload names, company names, notes, emails, or tokens.
 */
export function renderPublicReportOgPng(dto: PublicReportDto): Buffer {
  const baseline = escapeHtml(formatUsdSafe(dto.summary.baselineMonthlyCostUsd));
  const optimized = escapeHtml(formatUsdSafe(dto.summary.optimizedMonthlyCostUsd));
  const savings = escapeHtml(formatUsdSafe(dto.summary.monthlySavingsUsd));
  const savingsPct = escapeHtml(formatPctSafe(dto.summary.savingsPercentage));
  const workloadCount = Number.isInteger(dto.summary.workloadCount)
    ? dto.summary.workloadCount
    : dto.workloads.length;

  const hasConditional = dto.summary.potentialAdditionalMonthlySavingsUsd > 0;
  const conditionalText = hasConditional
    ? `Separate conditional upside (needs eval): +${escapeHtml(
        formatUsdSafe(dto.summary.potentialAdditionalMonthlySavingsUsd),
      )}/mo`
    : 'No separate conditional upside identified';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#0f172a" />
  <rect x="48" y="48" width="1104" height="534" rx="24" fill="#ffffff" />
  <rect x="48" y="48" width="1104" height="10" rx="5" fill="#2563eb" />

  <text x="96" y="120" font-family="DejaVu Sans, Arial, sans-serif" font-size="24" font-weight="700" fill="#2563eb">
    METERLINE · LLM COST OPTIMIZER
  </text>
  <text x="96" y="176" font-family="DejaVu Sans, Arial, sans-serif" font-size="42" font-weight="700" fill="#0f172a">
    LLM Cost Optimization Report
  </text>
  <text x="96" y="218" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" fill="#475569">
    ${workloadCount} analyzed ${workloadCount === 1 ? 'workload' : 'workloads'} · Compatible estimated savings
  </text>

  <rect x="96" y="264" width="316" height="176" rx="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2" />
  <text x="122" y="310" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" fill="#64748b">
    Baseline Monthly Spend
  </text>
  <text x="122" y="378" font-family="DejaVu Sans, Arial, sans-serif" font-size="40" font-weight="700" fill="#0f172a">
    ${baseline}
  </text>

  <rect x="442" y="264" width="316" height="176" rx="16" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2" />
  <text x="468" y="310" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" fill="#64748b">
    Compatible Optimized
  </text>
  <text x="468" y="378" font-family="DejaVu Sans, Arial, sans-serif" font-size="40" font-weight="700" fill="#1d4ed8">
    ${optimized}
  </text>

  <rect x="788" y="264" width="316" height="176" rx="16" fill="#ecfdf5" stroke="#6ee7b7" stroke-width="2" />
  <text x="814" y="310" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" fill="#065f46">
    Validated Est. Savings
  </text>
  <text x="814" y="372" font-family="DejaVu Sans, Arial, sans-serif" font-size="40" font-weight="700" fill="#047857">
    ${savings}/mo
  </text>
  <text x="814" y="414" font-family="DejaVu Sans, Arial, sans-serif" font-size="22" font-weight="600" fill="#047857">
    ${savingsPct} compatible reduction
  </text>

  <text x="96" y="496" font-family="DejaVu Sans, Arial, sans-serif" font-size="20" fill="#b45309">
    ${conditionalText}
  </text>
  <text x="96" y="540" font-family="DejaVu Sans, Arial, sans-serif" font-size="18" fill="#64748b">
    Estimates based on submitted assumptions and published pricing; not guaranteed savings.
  </text>
</svg>`;

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
  });
  return Buffer.from(resvg.render().asPng());
}

export function buildPublicReportMetaTags(params: {
  dto: PublicReportDto | null;
  shareUrl: string;
  ogImageUrl: string;
}): string {
  const safeShareUrl = escapeHtml(params.shareUrl);
  const safeOgImageUrl = escapeHtml(params.ogImageUrl);

  if (!params.dto) {
    return [
      '<meta name="robots" content="noindex, nofollow" />',
      '<meta name="referrer" content="no-referrer" />',
      '<meta property="og:title" content="Report Unavailable | Meterline" />',
      '<meta property="og:description" content="This shared LLM cost optimization report is unavailable, expired, or has been revoked." />',
      '<meta property="og:type" content="website" />',
      '<meta name="twitter:card" content="summary" />',
    ].join('\n    ');
  }

  const baseline = formatUsdSafe(params.dto.summary.baselineMonthlyCostUsd);
  const optimized = formatUsdSafe(params.dto.summary.optimizedMonthlyCostUsd);
  const savings = formatUsdSafe(params.dto.summary.monthlySavingsUsd);
  const pct = formatPctSafe(params.dto.summary.savingsPercentage);

  const title = escapeHtml(
    `LLM Cost Optimization Report: ${savings}/mo Estimated Savings (${pct}) | Meterline`,
  );
  const description = escapeHtml(
    `Compatible optimization estimate across ${params.dto.summary.workloadCount} workload(s): ${baseline}/mo baseline to ${optimized}/mo compatible optimized (${savings}/mo savings). Estimates only.`,
  );

  return [
    '<meta name="robots" content="noindex, nofollow" />',
    '<meta name="referrer" content="no-referrer" />',
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:url" content="${safeShareUrl}" />`,
    `<meta property="og:image" content="${safeOgImageUrl}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta property="og:image:type" content="image/png" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${safeOgImageUrl}" />`,
  ].join('\n    ');
}

export function buildCrawlerReportHtml(params: {
  dto: PublicReportDto | null;
  shareUrl: string;
  ogImageUrl: string;
}): string {
  const metaTags = buildPublicReportMetaTags(params);
  const pageTitle = params.dto
    ? 'LLM Cost Optimization Report | Meterline'
    : 'Report Unavailable | Meterline';

  const bodyText = params.dto
    ? `<h1>LLM Cost Optimization Report</h1><p>Compatible monthly spend: ${escapeHtml(
        formatUsdSafe(params.dto.summary.optimizedMonthlyCostUsd),
      )} (from ${escapeHtml(formatUsdSafe(params.dto.summary.baselineMonthlyCostUsd))}).</p><p><a href="${escapeHtml(
        params.shareUrl,
      )}">View interactive report</a></p>`
    : '<h1>Report Unavailable</h1><p>This shared report is invalid, expired, or has been revoked.</p>';

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${pageTitle}</title>
    ${metaTags}
  </head>
  <body>
    <main>${bodyText}</main>
  </body>
</html>`;
}
