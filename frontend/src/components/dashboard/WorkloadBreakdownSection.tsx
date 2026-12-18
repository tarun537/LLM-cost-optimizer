import { AlertTriangle, CheckCircle2, Layers, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatUsd } from '@/features/dashboard/chartData';
import type {
  AlternativeModelRecommendation,
  WorkloadCostAnalysisResult,
} from '@/types/costEngine';
import type { Workload } from '@/types/workload';
import { PROVIDER_OPTIONS, TASK_TYPE_OPTIONS, getOptionLabel } from '@/utils/workloadOptions';

interface WorkloadBreakdownSectionProps {
  workloads: WorkloadCostAnalysisResult[];
  enteredWorkloads: Workload[];
}

function AlternativeCard({
  alt,
  variant,
  compatibleOptimizedCostUsd,
}: {
  alt: AlternativeModelRecommendation;
  variant: 'compatible' | 'conditional';
  compatibleOptimizedCostUsd: number;
}) {
  const providerLabel = getOptionLabel(PROVIDER_OPTIONS, alt.provider);
  const isCompatible = variant === 'compatible';
  const incrementalVsCompatible = Number(
    (compatibleOptimizedCostUsd - alt.estimatedMonthlyCostUsd).toFixed(4),
  );
  const beatsCompatible = incrementalVsCompatible > 0;

  return (
    <div
      className={
        isCompatible
          ? 'rounded-lg border border-emerald-200/80 bg-background p-3 text-xs space-y-2'
          : 'rounded-lg border border-amber-200/80 bg-amber-50/40 p-3 text-xs space-y-2'
      }
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-foreground">{alt.displayName}</p>
          <p className="text-[11px] text-muted-foreground">{providerLabel}</p>
        </div>
        <Badge tone={isCompatible ? 'success' : 'warning'}>
          {isCompatible ? 'Compatible' : 'Conditional — Needs Eval'}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2">
        <span className="text-muted-foreground">
          Est. {formatUsd(alt.estimatedMonthlyCostUsd)}/mo
        </span>
        {isCompatible ? (
          <span className="font-semibold text-emerald-700">
            {alt.savingsPercentage}% less (-{formatUsd(alt.estimatedMonthlySavingsUsd)}/mo)
          </span>
        ) : beatsCompatible ? (
          <span className="font-semibold text-amber-800">
            -{formatUsd(incrementalVsCompatible)}/mo vs. compatible ({alt.savingsPercentage}% vs.
            baseline)
          </span>
        ) : (
          <span className="font-medium text-muted-foreground">
            Exceeds compatible spend ($0.00 additional savings)
          </span>
        )}
      </div>

      <p className="text-[11px] text-muted-foreground leading-relaxed">{alt.suitabilityNote}</p>

      {alt.tradeoffs.length > 0 && (
        <ul className="list-disc pl-4 text-[11px] text-muted-foreground space-y-0.5">
          {alt.tradeoffs.map((tradeoff, idx) => (
            <li key={idx}>{tradeoff}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function WorkloadBreakdownSection({
  workloads,
  enteredWorkloads,
}: WorkloadBreakdownSectionProps) {
  return (
    <section aria-labelledby="workload-breakdown-heading" className="space-y-4">
      <div className="flex items-center gap-2">
        <Layers className="h-5 w-5 text-primary" aria-hidden="true" />
        <h2 id="workload-breakdown-heading" className="text-lg font-semibold tracking-tight">
          Per-Workload Breakdown &amp; Optimization Explanations
        </h2>
      </div>

      <div className="space-y-6">
        {workloads.map((item, index) => {
          const matchingInput = enteredWorkloads.find(
            (w) => (item.workloadId && w.id === item.workloadId) || w.name === item.workloadName,
          );
          const resolvedTaskType = item.taskType ?? matchingInput?.taskType ?? 'other';
          const taskLabel = getOptionLabel(TASK_TYPE_OPTIONS, resolvedTaskType);
          const providerLabel = getOptionLabel(PROVIDER_OPTIONS, item.currentModel.provider);

          const appliedSteps = item.optimizationSteps.filter((s) => s.status === 'applied');
          const unappliedSteps = item.optimizationSteps.filter((s) => s.status !== 'applied');

          // Organize up to 3 top recommendations cleanly while keeping full group visibility
          const compatibleTop = item.alternativeGroups.compatible.slice(0, 3);
          const remainingSlots = Math.max(0, 3 - compatibleTop.length);
          const conditionalTop = item.alternativeGroups.conditional.slice(0, remainingSlots);

          return (
            <Card key={item.workloadId ?? `${item.workloadName}-${index}`}>
              <CardHeader>
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle>{item.workloadName}</CardTitle>
                      <Badge tone="neutral">{taskLabel}</Badge>
                    </div>
                    <CardDescription>
                      Current model: <strong>{item.currentModel.displayName}</strong> (
                      {providerLabel}, verified {item.currentModel.lastVerifiedDate}) &middot;{' '}
                      {item.usageSummary.monthlyRequests.toLocaleString()} reqs/mo
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">
                      Baseline: {formatUsd(item.baselineMonthlyCostUsd)}/mo
                    </Badge>
                    <Badge tone={item.monthlySavingsUsd > 0 ? 'success' : 'neutral'}>
                      Compatible Optimized: {formatUsd(item.optimizedMonthlyCostUsd)}/mo
                    </Badge>
                    <Badge tone={item.monthlySavingsUsd > 0 ? 'success' : 'neutral'}>
                      {item.monthlySavingsUsd > 0
                        ? `Saves ${formatUsd(item.monthlySavingsUsd)}/mo (${item.savingsPercentage}%)`
                        : 'No compatible savings ($0.00)'}
                    </Badge>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-6">
                {/* Applied vs Skipped/Unavailable Optimizations */}
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Applied Compatible Strategies ({appliedSteps.length})
                    </h4>
                    {appliedSteps.length === 0 ? (
                      <div className="rounded-lg border border-dashed bg-muted/20 p-3 text-xs text-muted-foreground">
                        No compatible optimization strategies reduced spend for this workload.
                      </div>
                    ) : (
                      <ul className="space-y-2">
                        {appliedSteps.map((step) => (
                          <li
                            key={step.lever}
                            className="rounded-lg border border-emerald-200/80 bg-emerald-50/30 p-3 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                                <CheckCircle2
                                  className="h-3.5 w-3.5 text-emerald-600"
                                  aria-hidden="true"
                                />
                                {step.label}
                              </span>
                              <Badge tone="success">
                                -{formatUsd(step.incrementalSavingsUsd)}/mo
                              </Badge>
                            </div>
                            <p className="text-muted-foreground">{step.reason}</p>
                            {step.assumptions.length > 0 && (
                              <p className="text-[11px] text-muted-foreground/90">
                                {step.assumptions.join(' ')}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Not Applied / Unavailable Strategies ({unappliedSteps.length})
                    </h4>
                    <ul className="space-y-1.5">
                      {unappliedSteps.map((step) => (
                        <li
                          key={step.lever}
                          className="rounded-lg border bg-background px-3 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-foreground">{step.label}</span>
                            <Badge tone={step.status === 'unavailable' ? 'warning' : 'neutral'}>
                              {step.status}
                            </Badge>
                          </div>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">{step.reason}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Conditional callout per workload if applicable */}
                {item.conditionalEvaluation.requiresEvaluation && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-amber-300/80 bg-amber-50/70 p-3 text-xs text-amber-950">
                    <AlertTriangle
                      className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-semibold">
                        Conditional upside requiring evaluation: +
                        {formatUsd(item.conditionalEvaluation.potentialAdditionalMonthlySavingsUsd)}
                        /mo
                      </p>
                      <p className="mt-0.5 text-amber-900/90">{item.conditionalEvaluation.note}</p>
                    </div>
                  </div>
                )}

                {/* Top 3 Alternative Models */}
                <div className="space-y-3">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Alternative Model Recommendations (Up to 3 Active Candidates)
                  </h4>

                  {compatibleTop.length === 0 && conditionalTop.length === 0 ? (
                    <div className="rounded-lg border border-dashed bg-muted/20 p-3 text-xs text-muted-foreground">
                      No lower-cost active alternatives met this workload&apos;s compatibility
                      thresholds.
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-3">
                      {compatibleTop.map((alt) => (
                        <AlternativeCard
                          key={`${alt.provider}:${alt.modelId}`}
                          alt={alt}
                          variant="compatible"
                          compatibleOptimizedCostUsd={item.optimizedMonthlyCostUsd}
                        />
                      ))}
                      {conditionalTop.map((alt) => (
                        <AlternativeCard
                          key={`${alt.provider}:${alt.modelId}`}
                          alt={alt}
                          variant="conditional"
                          compatibleOptimizedCostUsd={item.optimizedMonthlyCostUsd}
                        />
                      ))}
                    </div>
                  )}

                  {item.alternativeGroups.incompatible.length > 0 && (
                    <details className="rounded-lg border bg-muted/20 px-3 py-2 text-xs">
                      <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground">
                        Incompatible Alternatives ({item.alternativeGroups.incompatible.length}{' '}
                        excluded for quality, latency, context, or deprecation)
                      </summary>
                      <ul className="mt-2 space-y-1.5 border-t pt-2">
                        {item.alternativeGroups.incompatible.map((inc) => (
                          <li
                            key={`${inc.provider}:${inc.modelId}`}
                            className="flex items-start gap-2 text-[11px] text-muted-foreground"
                          >
                            <XCircle
                              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500"
                              aria-hidden="true"
                            />
                            <span>
                              <strong className="text-foreground">
                                {inc.displayName} ({getOptionLabel(PROVIDER_OPTIONS, inc.provider)}
                                ):
                              </strong>{' '}
                              {inc.reasons.join(' ')}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </section>
  );
}
