import { AlertTriangle, CheckCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { formatUsd } from '@/features/dashboard/chartData';
import type { CostAnalysisSummary } from '@/types/costEngine';

interface ConditionalSavingsSectionProps {
  totals: CostAnalysisSummary['totals'];
}

export function ConditionalSavingsSection({ totals }: ConditionalSavingsSectionProps) {
  const hasConditionalUpside = totals.potentialAdditionalMonthlySavingsUsd > 0;

  if (!hasConditionalUpside) {
    return (
      <section aria-labelledby="conditional-savings-heading">
        <Card className="border-border bg-card">
          <CardHeader>
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
              <CardTitle id="conditional-savings-heading">
                Conditional Alternatives Requiring Evaluation
              </CardTitle>
            </div>
            <CardDescription>
              No additional savings from conditional cross-provider or lower-tier alternatives were
              identified beyond your compatible optimizations.
            </CardDescription>
          </CardHeader>
        </Card>
      </section>
    );
  }

  return (
    <section aria-labelledby="conditional-savings-heading">
      <Card className="border-amber-300/80 bg-amber-50/60 shadow-sm">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-700" aria-hidden="true" />
              <CardTitle id="conditional-savings-heading" className="text-amber-950">
                Conditional Savings (Requires Quality &amp; Latency Evaluation)
              </CardTitle>
            </div>
            <Badge tone="warning">Excluded from primary savings</Badge>
          </div>
          <CardDescription className="text-amber-900/90">
            These potential savings come from cross-provider or lower-tier model alternatives. They
            are never added to your primary validated savings and require benchmark or staging
            evaluation for output quality and latency before implementation.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-amber-200 bg-white/80 p-4">
              <dt className="text-xs font-medium text-amber-900">
                Potential Additional Monthly Savings
              </dt>
              <dd className="mt-1 text-xl font-bold text-amber-800">
                +{formatUsd(totals.potentialAdditionalMonthlySavingsUsd)}
              </dd>
            </div>

            <div className="rounded-lg border border-amber-200 bg-white/80 p-4">
              <dt className="text-xs font-medium text-amber-900">
                Potential Additional Annual Savings
              </dt>
              <dd className="mt-1 text-xl font-bold text-amber-800">
                +{formatUsd(totals.potentialAdditionalAnnualSavingsUsd)}
              </dd>
            </div>

            <div className="rounded-lg border border-amber-200 bg-white/80 p-4">
              <dt className="text-xs font-medium text-amber-900">
                Potential Combined Monthly Spend (If Evaluated)
              </dt>
              <dd className="mt-1 text-xl font-bold text-amber-950">
                {formatUsd(totals.potentialCombinedMonthlyCostUsd)}
              </dd>
            </div>

            <div className="rounded-lg border border-amber-200 bg-white/80 p-4">
              <dt className="text-xs font-medium text-amber-900">
                Potential Combined Savings Percentage
              </dt>
              <dd className="mt-1 text-xl font-bold text-amber-800">
                {totals.potentialCombinedSavingsPercentage}%
              </dd>
              <p className="mt-1 text-[11px] text-amber-900/80">
                Only if conditional models pass evaluation
              </p>
            </div>
          </dl>
        </CardContent>
      </Card>
    </section>
  );
}
