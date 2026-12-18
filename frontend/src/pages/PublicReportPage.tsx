import * as React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Layers, ShieldCheck } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { LoadingState } from '@/components/LoadingState';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatUsd } from '@/features/dashboard/chartData';
import { fetchPublicReport, formatReportError } from '@/services/reportService';
import type { PublicReportDto } from '@/types/report';
import { PROVIDER_OPTIONS, TASK_TYPE_OPTIONS, getOptionLabel } from '@/utils/workloadOptions';

function upsertMeta(name: string, content: string): void {
  if (typeof document === 'undefined') {
    return;
  }
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function PublicReportPage() {
  const { token } = useParams<{ token: string }>();
  const [report, setReport] = React.useState<PublicReportDto | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);

  React.useEffect(() => {
    upsertMeta('robots', 'noindex, nofollow');
    upsertMeta('referrer', 'no-referrer');
  }, []);

  React.useEffect(() => {
    let active = true;

    async function loadReport() {
      if (!token) {
        setError('This shared report link is invalid.');
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const dto = await fetchPublicReport(token);
        if (active) {
          setReport(dto);
        }
      } catch (err) {
        if (active) {
          setReport(null);
          setError(formatReportError(err));
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadReport();
    return () => {
      active = false;
    };
  }, [token]);

  if (isLoading) {
    return <LoadingState label="Loading public optimization report..." />;
  }

  if (error || !report) {
    return (
      <div className="mx-auto max-w-2xl py-10">
        <Card className="border-rose-200 bg-card">
          <CardHeader>
            <div className="flex items-center gap-2 text-rose-700">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
              <CardTitle>Report Unavailable</CardTitle>
            </div>
            <CardDescription>
              {error ?? 'This shared report is unavailable, expired, or has been revoked.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link to="/workloads">
              <Button variant="primary">Analyze Your Own Workloads</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Sanitized Public Report · Estimates Only"
        title={report.reportTitle}
        description={`Generated ${new Date(report.generatedAt).toLocaleDateString()} · Valid until ${new Date(
          report.expiresAt,
        ).toLocaleDateString()}. ${report.estimateDisclaimer}`}
        actions={
          <Link to="/workloads">
            <Button variant="outline">Run Your Own Analysis</Button>
          </Link>
        }
      />

      {/* Primary Compatible Summary */}
      <Card className="border-primary/30 bg-card shadow-sm">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              <CardTitle>Compatible Spend &amp; Validated Savings</CardTitle>
            </div>
            <Badge tone="success">{report.summary.savingsPercentage}% compatible savings</Badge>
          </div>
          <CardDescription>{report.estimateDisclaimer}</CardDescription>
        </CardHeader>

        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border bg-background p-4">
              <dt className="text-xs font-medium text-muted-foreground">Baseline Monthly Spend</dt>
              <dd className="mt-1 text-2xl font-bold text-foreground">
                {formatUsd(report.summary.baselineMonthlyCostUsd)}
              </dd>
            </div>
            <div className="rounded-lg border bg-background p-4">
              <dt className="text-xs font-medium text-muted-foreground">
                Compatible Optimized Spend
              </dt>
              <dd className="mt-1 text-2xl font-bold text-primary">
                {formatUsd(report.summary.optimizedMonthlyCostUsd)}
              </dd>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
              <dt className="text-xs font-medium text-emerald-900">Validated Monthly Savings</dt>
              <dd className="mt-1 text-2xl font-bold text-emerald-700">
                {formatUsd(report.summary.monthlySavingsUsd)}
              </dd>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
              <dt className="text-xs font-medium text-emerald-900">Annualized Savings</dt>
              <dd className="mt-1 text-2xl font-bold text-emerald-700">
                {formatUsd(report.summary.annualSavingsUsd)}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {/* Conditional Savings (Strictly Separated) */}
      {report.summary.potentialAdditionalMonthlySavingsUsd > 0 && (
        <Card className="border-amber-300/80 bg-amber-50/60">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-5 w-5 text-amber-700" aria-hidden="true" />
                <CardTitle className="text-amber-950">
                  Conditional Savings (Requires Quality &amp; Latency Evaluation)
                </CardTitle>
              </div>
              <Badge tone="warning">Excluded from primary savings</Badge>
            </div>
            <CardDescription className="text-amber-900/90">
              {report.conditionalDisclaimer}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-lg border border-amber-200 bg-white/80 p-4">
                <dt className="text-xs font-medium text-amber-900">
                  Potential Additional Monthly Savings
                </dt>
                <dd className="mt-1 text-xl font-bold text-amber-800">
                  +{formatUsd(report.summary.potentialAdditionalMonthlySavingsUsd)}
                </dd>
              </div>
              <div className="rounded-lg border border-amber-200 bg-white/80 p-4">
                <dt className="text-xs font-medium text-amber-900">
                  Potential Combined Spend (If Evaluated)
                </dt>
                <dd className="mt-1 text-xl font-bold text-amber-950">
                  {formatUsd(report.summary.potentialCombinedMonthlyCostUsd)}
                </dd>
              </div>
              <div className="rounded-lg border border-amber-200 bg-white/80 p-4">
                <dt className="text-xs font-medium text-amber-900">Potential Combined Savings %</dt>
                <dd className="mt-1 text-xl font-bold text-amber-800">
                  {report.summary.potentialCombinedSavingsPercentage}%
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      )}

      {/* Generic Per-Workload Breakdown */}
      <section aria-labelledby="public-workloads-heading" className="space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="h-5 w-5 text-primary" aria-hidden="true" />
          <h2 id="public-workloads-heading" className="text-lg font-semibold tracking-tight">
            Workload Breakdown ({report.workloads.length})
          </h2>
        </div>

        <div className="space-y-4">
          {report.workloads.map((wl) => (
            <Card key={wl.label}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{wl.label}</CardTitle>
                    <Badge tone="neutral">{getOptionLabel(TASK_TYPE_OPTIONS, wl.taskType)}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">
                      Baseline: {formatUsd(wl.baselineMonthlyCostUsd)}/mo
                    </Badge>
                    <Badge tone={wl.monthlySavingsUsd > 0 ? 'success' : 'neutral'}>
                      Compatible: {formatUsd(wl.optimizedMonthlyCostUsd)}/mo
                    </Badge>
                  </div>
                </div>
                <CardDescription>
                  {wl.currentModelName} ({getOptionLabel(PROVIDER_OPTIONS, wl.currentProvider)})
                  &middot; {wl.monthlyRequests.toLocaleString()} reqs/mo
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3">
                {wl.appliedStrategies.length > 0 ? (
                  <ul className="flex flex-wrap gap-2">
                    {wl.appliedStrategies.map((strategy) => (
                      <li key={strategy.label}>
                        <Badge tone="success">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {strategy.label} (-{formatUsd(strategy.incrementalSavingsUsd)}/mo)
                        </Badge>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No compatible optimization strategies reduced spend for this workload.
                  </p>
                )}

                {wl.conditionalEvaluation.requiresEvaluation && (
                  <p className="text-xs text-amber-800">
                    Separate conditional upside requiring evaluation: +
                    {formatUsd(wl.conditionalEvaluation.potentialAdditionalMonthlySavingsUsd)}/mo
                  </p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
