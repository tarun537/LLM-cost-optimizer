import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Calculator,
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { useWorkloads } from '@/hooks/useWorkloads';
import {
  LATENCY_OPTIONS,
  PROVIDER_OPTIONS,
  QUALITY_OPTIONS,
  TASK_TYPE_OPTIONS,
  getOptionLabel,
} from '@/utils/workloadOptions';

export function WorkloadReviewPage() {
  const { workloads, isHydrated, analysisResult, analysisError, isAnalyzing, runCostAnalysis } =
    useWorkloads();
  const navigate = useNavigate();

  if (!isHydrated) {
    return <LoadingState label="Loading workload summary..." />;
  }

  const handleRunAnalysis = async () => {
    const summary = await runCostAnalysis();
    if (summary) {
      navigate('/results');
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
            {analysisResult && workloads.length > 0 && (
              <Link to="/results">
                <Button variant="outline">
                  <BarChart3 className="h-4 w-4" aria-hidden="true" />
                  View Results Dashboard
                </Button>
              </Link>
            )}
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
