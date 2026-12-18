import { Info } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import type { CostAnalysisSummary } from '@/types/costEngine';

interface AssumptionsSectionProps {
  analysis: CostAnalysisSummary;
}

export function AssumptionsSection({ analysis }: AssumptionsSectionProps) {
  return (
    <section aria-labelledby="assumptions-limitations-heading">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Info className="h-5 w-5 text-primary" aria-hidden="true" />
            <CardTitle id="assumptions-limitations-heading">
              Assumptions, Methodology &amp; Limitations
            </CardTitle>
          </div>
          <CardDescription>{analysis.suitabilityDisclaimer}</CardDescription>
        </CardHeader>

        <CardContent className="grid gap-6 md:grid-cols-2 text-xs text-muted-foreground">
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-foreground">Important Limitations</h4>
            <ul className="list-disc space-y-1.5 pl-4 leading-relaxed">
              <li>
                Costs are deterministic estimates based on your submitted request volumes, average
                token assumptions, and verified provider pricing metadata.
              </li>
              <li>
                Real-world production spend may differ if actual prompt/completion lengths, cache
                hit ratios, or provider pricing schedules change.
              </li>
              <li>
                Conditional alternatives require quality and latency evaluation before production
                adoption and are excluded from primary savings totals.
              </li>
              <li>
                Estimated savings are not guaranteed savings; verify model behavior on
                representative evaluation sets prior to switching traffic.
              </li>
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-foreground">
              Non-Double-Counting Safeguards
            </h4>
            <ul className="list-disc space-y-1.5 pl-4 leading-relaxed">
              {analysis.doubleCountingGuards.map((guard, idx) => (
                <li key={idx}>{guard}</li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}
