import { AlertCircle, ArrowLeft, BarChart3, Calculator, Loader2, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { PageHeader } from '@/components/PageHeader';
import { AssumptionsSection } from '@/components/dashboard/AssumptionsSection';
import { ConditionalSavingsSection } from '@/components/dashboard/ConditionalSavingsSection';
import { DashboardChartsSection } from '@/components/dashboard/DashboardChartsSection';
import { FinancialSummarySection } from '@/components/dashboard/FinancialSummarySection';
import { LeadCaptureSection } from '@/components/dashboard/LeadCaptureSection';
import { ShareReportSection } from '@/components/dashboard/ShareReportSection';
import { WorkloadBreakdownSection } from '@/components/dashboard/WorkloadBreakdownSection';
import { Button } from '@/components/ui/Button';
import { useWorkloads } from '@/hooks/useWorkloads';

export function ResultsDashboardPage() {
  const { workloads, isHydrated, analysisResult, analysisError, isAnalyzing, runCostAnalysis } =
    useWorkloads();

  if (!isHydrated) {
    return <LoadingState label="Loading results dashboard..." />;
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Phase 6 — Deterministic Cost Optimization Results"
        title="Cost Analysis Results Dashboard"
        description="Review validated compatible savings, separate conditional alternatives requiring evaluation, per-workload breakdowns, and non-double-counted strategy impacts."
        actions={
          <>
            <Link to="/workloads/review">
              <Button variant="outline">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Review
              </Button>
            </Link>
            {workloads.length > 0 && (
              <Button
                variant="primary"
                disabled={isAnalyzing}
                onClick={() => void runCostAnalysis()}
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Running Analysis...
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Run Analysis Again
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

      {isAnalyzing && !analysisResult && (
        <LoadingState label="Running deterministic cost analysis across your workloads..." />
      )}

      {!isAnalyzing && !analysisResult && workloads.length === 0 && (
        <EmptyState
          icon={BarChart3}
          title="No workloads analyzed yet"
          description="Add one or more AI workloads first, review them, and run deterministic cost analysis to view your dashboard."
          action={
            <Link to="/workloads">
              <Button variant="primary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Go to Workload Entry
              </Button>
            </Link>
          }
        />
      )}

      {!isAnalyzing && !analysisResult && workloads.length > 0 && (
        <EmptyState
          icon={Calculator}
          title="Ready to analyze your workloads"
          description={`You have ${workloads.length} ${
            workloads.length === 1 ? 'workload' : 'workloads'
          } saved. Run deterministic cost analysis to generate your dashboard.`}
          action={
            <Button variant="primary" disabled={isAnalyzing} onClick={() => void runCostAnalysis()}>
              <Calculator className="h-4 w-4" aria-hidden="true" />
              Run Cost Analysis
            </Button>
          }
        />
      )}

      {analysisResult && (
        <div className="space-y-8">
          <FinancialSummarySection totals={analysisResult.totals} />
          <ConditionalSavingsSection totals={analysisResult.totals} />
          <DashboardChartsSection analysis={analysisResult} />
          <WorkloadBreakdownSection
            workloads={analysisResult.workloads}
            enteredWorkloads={workloads}
          />
          <AssumptionsSection analysis={analysisResult} />
          <ShareReportSection
            analysisId={analysisResult.analysisId}
            ownerToken={analysisResult.ownerToken}
          />
          <LeadCaptureSection />
        </div>
      )}
    </div>
  );
}
