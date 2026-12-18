import * as React from 'react';
import { BarChart3 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import {
  buildMonthlyCostComparisonData,
  buildOptimizationImpactData,
  buildWorkloadComparisonData,
  formatUsd,
} from '@/features/dashboard/chartData';
import type { CostAnalysisSummary } from '@/types/costEngine';

interface DashboardChartsSectionProps {
  analysis: CostAnalysisSummary;
}

function EmptyChartState({ message }: { message: string }) {
  return (
    <div className="flex min-h-[180px] items-center justify-center rounded-lg border border-dashed bg-muted/20 p-6 text-center text-xs text-muted-foreground">
      {message}
    </div>
  );
}

export function DashboardChartsSection({ analysis }: DashboardChartsSectionProps) {
  const monthlyChart = React.useMemo(
    () => buildMonthlyCostComparisonData(analysis.totals),
    [analysis.totals],
  );
  const workloadChart = React.useMemo(
    () => buildWorkloadComparisonData(analysis.workloads),
    [analysis.workloads],
  );
  const impactChart = React.useMemo(
    () => buildOptimizationImpactData(analysis.workloads),
    [analysis.workloads],
  );

  const [hoveredMonthlyBar, setHoveredMonthlyBar] = React.useState<'baseline' | 'optimized' | null>(
    null,
  );
  const [hoveredWorkloadId, setHoveredWorkloadId] = React.useState<string | null>(null);
  const [hoveredLever, setHoveredLever] = React.useState<string | null>(null);

  return (
    <section aria-labelledby="cost-charts-heading" className="space-y-4">
      <div className="flex items-center gap-2">
        <BarChart3 className="h-5 w-5 text-primary" aria-hidden="true" />
        <h2 id="cost-charts-heading" className="text-lg font-semibold tracking-tight">
          Compatible Cost &amp; Optimization Charts
        </h2>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Chart 1: Monthly Cost Comparison */}
        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="text-base">Monthly Cost Comparison</CardTitle>
            <CardDescription>
              Baseline spend vs. compatible optimized spend (excludes conditional alternatives).
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-between space-y-4">
            {!monthlyChart ? (
              <EmptyChartState message="Insufficient spend data to display monthly cost comparison." />
            ) : (
              <>
                <div
                  className="space-y-4"
                  role="img"
                  aria-label={`Monthly cost comparison: baseline ${formatUsd(monthlyChart.baselineUsd)}, compatible optimized ${formatUsd(monthlyChart.optimizedUsd)}, difference ${formatUsd(monthlyChart.savingsUsd)}`}
                >
                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-slate-500" aria-hidden="true" />
                      Baseline Spend
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" aria-hidden="true" />
                      Compatible Optimized
                    </span>
                  </div>

                  <div className="space-y-3">
                    <div
                      tabIndex={0}
                      onMouseEnter={() => setHoveredMonthlyBar('baseline')}
                      onMouseLeave={() => setHoveredMonthlyBar(null)}
                      onFocus={() => setHoveredMonthlyBar('baseline')}
                      onBlur={() => setHoveredMonthlyBar(null)}
                      className="space-y-1 rounded-md p-1.5 transition-colors hover:bg-muted/40 focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span>Baseline Monthly Spend</span>
                        <span className="font-semibold text-foreground">
                          {formatUsd(monthlyChart.baselineUsd)}
                        </span>
                      </div>
                      <div className="h-6 w-full overflow-hidden rounded-md bg-secondary">
                        <div
                          className="h-full rounded-md bg-slate-500 transition-all"
                          style={{ width: '100%' }}
                        />
                      </div>
                    </div>

                    <div
                      tabIndex={0}
                      onMouseEnter={() => setHoveredMonthlyBar('optimized')}
                      onMouseLeave={() => setHoveredMonthlyBar(null)}
                      onFocus={() => setHoveredMonthlyBar('optimized')}
                      onBlur={() => setHoveredMonthlyBar(null)}
                      className="space-y-1 rounded-md p-1.5 transition-colors hover:bg-muted/40 focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span>Compatible Optimized Spend</span>
                        <span className="font-semibold text-emerald-700">
                          {formatUsd(monthlyChart.optimizedUsd)}
                        </span>
                      </div>
                      <div className="h-6 w-full overflow-hidden rounded-md bg-secondary">
                        <div
                          className="h-full rounded-md bg-emerald-600 transition-all"
                          style={{
                            width: `${Math.max(
                              monthlyChart.optimizedUsd > 0 ? 4 : 0,
                              Math.round(
                                (monthlyChart.optimizedUsd / monthlyChart.maxValueUsd) * 100,
                              ),
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  {hoveredMonthlyBar === 'baseline' ? (
                    <span>
                      Current monthly baseline:{' '}
                      <strong className="text-foreground">
                        {formatUsd(monthlyChart.baselineUsd)}
                      </strong>
                    </span>
                  ) : hoveredMonthlyBar === 'optimized' ? (
                    <span>
                      Compatible optimized spend:{' '}
                      <strong className="text-emerald-700">
                        {formatUsd(monthlyChart.optimizedUsd)}
                      </strong>
                    </span>
                  ) : (
                    <span>
                      Compatible difference:{' '}
                      <strong className="text-emerald-700">
                        -{formatUsd(monthlyChart.savingsUsd)}/mo ({monthlyChart.savingsPercentage}%)
                      </strong>
                    </span>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Chart 2: Per-Workload Cost Comparison */}
        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="text-base">Per-Workload Cost Comparison</CardTitle>
            <CardDescription>
              Baseline vs. compatible optimized monthly spend per workload.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-between space-y-4">
            {workloadChart.items.length === 0 ? (
              <EmptyChartState message="No positive-spend workloads available to chart." />
            ) : (
              <>
                <div
                  className="space-y-3"
                  role="img"
                  aria-label={`Per-workload cost comparison across ${workloadChart.items.length} workloads`}
                >
                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-slate-500" aria-hidden="true" />
                      Baseline
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" aria-hidden="true" />
                      Compatible Optimized
                    </span>
                  </div>

                  <div className="space-y-3 max-h-[260px] overflow-y-auto pr-1">
                    {workloadChart.items.map((item) => {
                      const basePct = Math.round(
                        (item.baselineUsd / workloadChart.maxValueUsd) * 100,
                      );
                      const optPct = Math.round(
                        (item.optimizedUsd / workloadChart.maxValueUsd) * 100,
                      );
                      return (
                        <div
                          key={item.id}
                          tabIndex={0}
                          onMouseEnter={() => setHoveredWorkloadId(item.id)}
                          onMouseLeave={() => setHoveredWorkloadId(null)}
                          onFocus={() => setHoveredWorkloadId(item.id)}
                          onBlur={() => setHoveredWorkloadId(null)}
                          className="space-y-1 rounded-md p-1.5 transition-colors hover:bg-muted/40 focus:outline-none focus:ring-2 focus:ring-ring"
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate font-medium text-foreground">
                              {item.name}
                            </span>
                            <span className="shrink-0 text-muted-foreground">
                              {formatUsd(item.baselineUsd)} &rarr; {formatUsd(item.optimizedUsd)}
                            </span>
                          </div>
                          <div className="space-y-1">
                            <div className="h-2.5 w-full overflow-hidden rounded bg-secondary">
                              <div
                                className="h-full rounded bg-slate-500"
                                style={{ width: `${Math.max(4, basePct)}%` }}
                              />
                            </div>
                            <div className="h-2.5 w-full overflow-hidden rounded bg-secondary">
                              <div
                                className="h-full rounded bg-emerald-600"
                                style={{
                                  width: `${item.optimizedUsd > 0 ? Math.max(4, optPct) : 0}%`,
                                }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  {(() => {
                    const active = workloadChart.items.find((i) => i.id === hoveredWorkloadId);
                    if (active) {
                      return (
                        <span>
                          <strong className="text-foreground">{active.name}:</strong> saves{' '}
                          <strong className="text-emerald-700">
                            {formatUsd(active.savingsUsd)}/mo ({active.savingsPercentage}%)
                          </strong>
                        </span>
                      );
                    }
                    return (
                      <span>
                        Showing {workloadChart.items.length}{' '}
                        {workloadChart.items.length === 1 ? 'workload' : 'workloads'} (hover or
                        focus a row for details).
                      </span>
                    );
                  })()}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Chart 3: Optimization Impact */}
        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="text-base">Optimization Impact</CardTitle>
            <CardDescription>
              Non-double-counted savings from applied compatible strategies only.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-between space-y-4">
            {impactChart.length === 0 ? (
              <EmptyChartState message="No compatible optimization strategies produced savings yet. Conditional alternatives require evaluation first." />
            ) : (
              <>
                <div
                  className="space-y-3"
                  role="img"
                  aria-label={`Optimization impact by compatible strategy: ${impactChart
                    .map((i) => `${i.label} ${formatUsd(i.savingsUsd)}`)
                    .join(', ')}`}
                >
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-600" aria-hidden="true" />
                    <span>Validated Compatible Strategy Contribution</span>
                  </div>

                  <div className="space-y-3">
                    {impactChart.map((item) => (
                      <div
                        key={item.lever}
                        tabIndex={0}
                        onMouseEnter={() => setHoveredLever(item.lever)}
                        onMouseLeave={() => setHoveredLever(null)}
                        onFocus={() => setHoveredLever(item.lever)}
                        onBlur={() => setHoveredLever(null)}
                        className="space-y-1 rounded-md p-1.5 transition-colors hover:bg-muted/40 focus:outline-none focus:ring-2 focus:ring-ring"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-foreground">{item.label}</span>
                          <span className="font-semibold text-emerald-700">
                            -{formatUsd(item.savingsUsd)}/mo ({item.sharePercentage}%)
                          </span>
                        </div>
                        <div className="h-4 w-full overflow-hidden rounded bg-secondary">
                          <div
                            className="h-full rounded bg-emerald-600"
                            style={{ width: `${Math.max(5, Math.round(item.sharePercentage))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  {(() => {
                    const active = impactChart.find((i) => i.lever === hoveredLever);
                    if (active) {
                      return (
                        <span>
                          <strong className="text-foreground">{active.label}:</strong> accounts for{' '}
                          <strong className="text-emerald-700">{active.sharePercentage}%</strong> of
                          compatible savings.
                        </span>
                      );
                    }
                    return (
                      <span>
                        Sequential pipeline prevents double-counting across overlapping levers.
                      </span>
                    );
                  })()}
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </section>
  );
}
