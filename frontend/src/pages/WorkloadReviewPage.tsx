import * as React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calculator,
  CheckCircle2,
  Layers,
  Loader2,
  Pencil,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useWorkloads } from '@/hooks/useWorkloads';
import { analyzeWorkloadsCost, formatCostEngineError } from '@/services/costEngineService';
import type { CostAnalysisSummary } from '@/types/costEngine';
import {
  LATENCY_OPTIONS,
  PROVIDER_OPTIONS,
  QUALITY_OPTIONS,
  TASK_TYPE_OPTIONS,
  getOptionLabel,
} from '@/utils/workloadOptions';

function formatUsd(value: number): string {
  return `$${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  })}`;
}

export function WorkloadReviewPage() {
  const { workloads, isHydrated } = useWorkloads();
  const navigate = useNavigate();

  const [isAnalyzing, setIsAnalyzing] = React.useState(false);
  const [analysisError, setAnalysisError] = React.useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = React.useState<CostAnalysisSummary | null>(null);

  if (!isHydrated) {
    return <LoadingState label="Loading workload summary..." />;
  }

  const handleRunAnalysis = async () => {
    setAnalysisError(null);
    setIsAnalyzing(true);

    try {
      const summary = await analyzeWorkloadsCost(workloads);
      setAnalysisResult(summary);
    } catch (error) {
      setAnalysisResult(null);
      setAnalysisError(formatCostEngineError(error));
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Step 2 of 2 — Review & Deterministic Cost Analysis"
        title="Review your AI workloads"
        description="Verify the entered workload profiles and run deterministic cost analysis against verified provider pricing."
        actions={
          <>
            <Link to="/workloads">
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Workload Entry
              </Button>
            </Link>
            {workloads.length > 0 && (
              <Button
                variant="primary"
                disabled={isAnalyzing}
                onClick={() => void handleRunAnalysis()}
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Analyzing Costs...
                  </>
                ) : (
                  <>
                    <Calculator className="h-4 w-4" aria-hidden="true" />
                    Run Cost Analysis
                  </>
                )}
              </Button>
            )}
          </>
        }
      />

      {analysisError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{analysisError}</p>
        </div>
      )}

      {analysisResult && (
        <section aria-labelledby="cost-analysis-summary-heading" className="space-y-6">
          <Card className="border-primary/40 bg-card shadow-sm">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                  <CardTitle id="cost-analysis-summary-heading">
                    Deterministic Cost Analysis Summary
                  </CardTitle>
                </div>
                <Badge tone="success">
                  {analysisResult.totals.savingsPercentage}% estimated savings
                </Badge>
              </div>
              <CardDescription>{analysisResult.suitabilityDisclaimer}</CardDescription>
            </CardHeader>

            <CardContent className="space-y-6">
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border bg-background p-4">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Baseline Monthly Spend
                  </dt>
                  <dd className="mt-1 text-xl font-bold text-foreground">
                    {formatUsd(analysisResult.totals.baselineMonthlyCostUsd)}
                  </dd>
                </div>
                <div className="rounded-lg border bg-background p-4">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Optimized Spend (Compatible)
                  </dt>
                  <dd className="mt-1 text-xl font-bold text-primary">
                    {formatUsd(analysisResult.totals.optimizedMonthlyCostUsd)}
                  </dd>
                </div>
                <div className="rounded-lg border bg-background p-4">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Estimated Monthly Savings
                  </dt>
                  <dd className="mt-1 text-xl font-bold text-emerald-700">
                    {formatUsd(analysisResult.totals.monthlySavingsUsd)}
                  </dd>
                </div>
                <div className="rounded-lg border bg-background p-4">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Estimated Annual Savings
                  </dt>
                  <dd className="mt-1 text-xl font-bold text-emerald-700">
                    {formatUsd(analysisResult.totals.annualSavingsUsd)}
                  </dd>
                </div>
              </dl>

              {analysisResult.totals.potentialAdditionalMonthlySavingsUsd > 0 && (
                <div className="rounded-xl border border-amber-300/70 bg-amber-50/70 p-4 text-sm text-amber-950">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold">
                      Potential Additional Savings (Requires Quality &amp; Latency Evaluation):
                    </span>
                    <Badge tone="warning">
                      +{formatUsd(analysisResult.totals.potentialAdditionalMonthlySavingsUsd)}/mo (+
                      {formatUsd(analysisResult.totals.potentialAdditionalAnnualSavingsUsd)}/yr)
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-amber-900/90">
                    Excluded from primary validated savings above. If conditional alternatives pass
                    evaluation, combined monthly spend is estimated at{' '}
                    <strong>
                      {formatUsd(analysisResult.totals.potentialCombinedMonthlyCostUsd)}
                    </strong>{' '}
                    ({analysisResult.totals.potentialCombinedSavingsPercentage}% total reduction).
                  </p>
                </div>
              )}

              <div className="space-y-4">
                {analysisResult.workloads.map((item, index) => (
                  <div
                    key={item.workloadId ?? `${item.workloadName}-${index}`}
                    className="rounded-xl border bg-background p-4 space-y-4"
                  >
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <h3 className="text-base font-semibold text-foreground">
                          {item.workloadName}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Baseline: {item.currentModel.displayName} (verified{' '}
                          {item.currentModel.lastVerifiedDate})
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <Badge tone="neutral">
                          Baseline: {formatUsd(item.baselineMonthlyCostUsd)}/mo
                        </Badge>
                        <Badge tone="success">
                          Optimized: {formatUsd(item.optimizedMonthlyCostUsd)}/mo (
                          {item.savingsPercentage}% saved)
                        </Badge>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Optimization Steps (Sequential, Non-Double-Counted)
                      </p>
                      <ul className="space-y-1.5 text-xs">
                        {item.optimizationSteps.map((step) => (
                          <li
                            key={step.lever}
                            className="flex flex-col justify-between gap-1 rounded-md border bg-card px-3 py-2 sm:flex-row sm:items-center"
                          >
                            <div>
                              <span className="font-semibold text-foreground">{step.label}: </span>
                              <span className="text-muted-foreground">{step.reason}</span>
                            </div>
                            <Badge
                              tone={
                                step.status === 'applied'
                                  ? 'success'
                                  : step.status === 'unavailable'
                                    ? 'warning'
                                    : 'neutral'
                              }
                            >
                              {step.status === 'applied'
                                ? `-${formatUsd(step.incrementalSavingsUsd)}`
                                : step.status}
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {item.conditionalEvaluation.requiresEvaluation && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-950">
                        <span className="font-semibold">
                          Potential additional savings requiring evaluation: +
                          {formatUsd(
                            item.conditionalEvaluation.potentialAdditionalMonthlySavingsUsd,
                          )}
                          /mo
                        </span>{' '}
                        <span className="text-amber-900/90">
                          — {item.conditionalEvaluation.note}
                        </span>
                      </div>
                    )}

                    {(item.alternativeGroups.compatible.length > 0 ||
                      item.alternativeGroups.conditional.length > 0 ||
                      item.alternativeGroups.incompatible.length > 0) && (
                      <div className="space-y-3">
                        {item.alternativeGroups.compatible.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                              Compatible Alternatives (Eligible for Estimated Savings)
                            </p>
                            <div className="grid gap-2 sm:grid-cols-3">
                              {item.alternativeGroups.compatible.map((alt) => (
                                <div
                                  key={`${alt.provider}:${alt.modelId}`}
                                  className="rounded-lg border bg-card p-3 text-xs space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-foreground">
                                      {alt.displayName}
                                    </span>
                                    <Badge tone="success">{alt.savingsPercentage}% less</Badge>
                                  </div>
                                  <p className="text-muted-foreground">
                                    {formatUsd(alt.estimatedMonthlyCostUsd)}/mo &middot;{' '}
                                    {alt.suitabilityNote}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {item.alternativeGroups.conditional.length > 0 && (
                          <div className="space-y-1.5">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                              Conditional Alternatives (Requires Evaluation &mdash; Excluded from
                              Primary Savings)
                            </p>
                            <div className="grid gap-2 sm:grid-cols-3">
                              {item.alternativeGroups.conditional.slice(0, 3).map((alt) => (
                                <div
                                  key={`${alt.provider}:${alt.modelId}`}
                                  className="rounded-lg border border-amber-200/80 bg-card p-3 text-xs space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-foreground">
                                      {alt.displayName}
                                    </span>
                                    <Badge tone="warning">{alt.savingsPercentage}% est. less</Badge>
                                  </div>
                                  <p className="text-muted-foreground">
                                    {formatUsd(alt.estimatedMonthlyCostUsd)}/mo &middot; Estimate:
                                    needs eval
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {item.alternativeGroups.incompatible.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                              Incompatible Alternatives (
                              {item.alternativeGroups.incompatible.length} excluded)
                            </p>
                            <ul className="space-y-1 text-xs text-muted-foreground">
                              {item.alternativeGroups.incompatible.slice(0, 3).map((inc) => (
                                <li key={`${inc.provider}:${inc.modelId}`}>
                                  <span className="font-medium text-foreground">
                                    {inc.displayName}:
                                  </span>{' '}
                                  {inc.reasons[0]}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </section>
      )}

      {workloads.length === 0 ? (
        <EmptyState
          icon={Layers}
          title="No workloads to review yet"
          description="Enter at least one AI workload first so you can review its token and latency profile here."
          action={
            <Link to="/workloads">
              <Button variant="primary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Go to Workload Entry
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Badge tone="neutral">
              Workloads ready for review:{' '}
              <strong className="font-semibold">{workloads.length}</strong>
            </Badge>
          </div>

          <div className="grid gap-4">
            {workloads.map((workload) => (
              <Card key={workload.id}>
                <CardHeader className="pb-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle>{workload.name}</CardTitle>
                        <Badge tone="neutral">
                          {getOptionLabel(TASK_TYPE_OPTIONS, workload.taskType)}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {getOptionLabel(PROVIDER_OPTIONS, workload.provider)} &middot;{' '}
                        <code className="rounded bg-secondary px-1.5 py-0.5 text-xs text-foreground">
                          {workload.modelName}
                        </code>
                      </p>
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(`/workloads?edit=${encodeURIComponent(workload.id)}`)}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit Workload
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="border-t pt-4">
                  <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    <div>
                      <dt className="text-xs font-medium text-muted-foreground">
                        Monthly Requests
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-foreground">
                        {workload.monthlyRequests.toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-muted-foreground">
                        Input Tokens / Req
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-foreground">
                        {workload.averageInputTokens.toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-muted-foreground">
                        Output Tokens / Req
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-foreground">
                        {workload.averageOutputTokens.toLocaleString()}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-muted-foreground">
                        Quality Requirement
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-foreground">
                        {getOptionLabel(QUALITY_OPTIONS, workload.qualityRequirement)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-medium text-muted-foreground">
                        Latency Requirement
                      </dt>
                      <dd className="mt-1 text-sm font-semibold text-foreground">
                        {getOptionLabel(LATENCY_OPTIONS, workload.latencyRequirement)}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
                    <span>Cacheable input: {workload.cacheableInputPercentage}%</span>
                    <span>Batch eligible: {workload.batchEligible ? 'Yes' : 'No'}</span>
                    {workload.notes.trim().length > 0 && <span>Notes: {workload.notes}</span>}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
