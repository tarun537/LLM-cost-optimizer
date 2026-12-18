import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatUsd } from '@/features/dashboard/chartData';
import type { CostAnalysisSummary } from '@/types/costEngine';

interface FinancialSummarySectionProps {
  totals: CostAnalysisSummary['totals'];
}

export function FinancialSummarySection({ totals }: FinancialSummarySectionProps) {
  return (
    <section aria-labelledby="financial-summary-heading">
      <Card className="border-primary/30 bg-card shadow-sm">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
              <CardTitle id="financial-summary-heading">
                Primary Compatible Spend &amp; Savings Summary
              </CardTitle>
            </div>
            <Badge tone="success">{totals.savingsPercentage}% compatible estimated savings</Badge>
          </div>
          <CardDescription>
            Reflects validated compatible optimizations only (same-provider/tier model matches,
            prompt caching, and batch pricing). These are deterministic estimates, not guaranteed
            savings, and exclude conditional alternatives requiring evaluation.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-lg border bg-background p-4">
              <dt className="text-xs font-medium text-muted-foreground">Current Monthly Spend</dt>
              <dd className="mt-1 text-2xl font-bold tracking-tight text-foreground">
                {formatUsd(totals.baselineMonthlyCostUsd)}
              </dd>
              <p className="mt-1 text-[11px] text-muted-foreground">
                Across {totals.workloadCount}{' '}
                {totals.workloadCount === 1 ? 'workload' : 'workloads'}
              </p>
            </div>

            <div className="rounded-lg border bg-background p-4">
              <dt className="text-xs font-medium text-muted-foreground">
                Optimized Monthly Spend (Compatible)
              </dt>
              <dd className="mt-1 text-2xl font-bold tracking-tight text-primary">
                {formatUsd(totals.optimizedMonthlyCostUsd)}
              </dd>
              <p className="mt-1 text-[11px] text-muted-foreground">Excludes unverified swaps</p>
            </div>

            <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 p-4">
              <dt className="text-xs font-medium text-emerald-900">Estimated Monthly Savings</dt>
              <dd className="mt-1 text-2xl font-bold tracking-tight text-emerald-700">
                {formatUsd(totals.monthlySavingsUsd)}
              </dd>
              <p className="mt-1 text-[11px] text-emerald-800/80">Compatible optimizations only</p>
            </div>

            <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 p-4">
              <dt className="text-xs font-medium text-emerald-900">Estimated Annual Savings</dt>
              <dd className="mt-1 text-2xl font-bold tracking-tight text-emerald-700">
                {formatUsd(totals.annualSavingsUsd)}
              </dd>
              <p className="mt-1 text-[11px] text-emerald-800/80">12-month projection</p>
            </div>

            <div className="rounded-lg border border-emerald-200/80 bg-emerald-50/40 p-4">
              <dt className="text-xs font-medium text-emerald-900">Savings Percentage</dt>
              <dd className="mt-1 flex items-center gap-1.5 text-2xl font-bold tracking-tight text-emerald-700">
                <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                {totals.savingsPercentage}%
              </dd>
              <p className="mt-1 text-[11px] text-emerald-800/80">Relative to baseline spend</p>
            </div>
          </dl>
        </CardContent>
      </Card>
    </section>
  );
}
