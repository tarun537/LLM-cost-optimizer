import { ChevronDown, ChevronUp, Copy, Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader } from '@/components/ui/Card';
import { WorkloadForm } from '@/components/workloads/WorkloadForm';
import type { Workload, WorkloadDraft } from '@/types/workload';
import {
  LATENCY_OPTIONS,
  PROVIDER_OPTIONS,
  QUALITY_OPTIONS,
  TASK_TYPE_OPTIONS,
  getOptionLabel,
} from '@/utils/workloadOptions';

interface WorkloadCardProps {
  workload: Workload;
  isExpanded: boolean;
  isEditing: boolean;
  onToggleExpand: () => void;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: (draft: WorkloadDraft) => void;
  onDuplicate: () => void;
  onRequestRemove: () => void;
  onDirtyChange: (isDirty: boolean) => void;
}

export function WorkloadCard({
  workload,
  isExpanded,
  isEditing,
  onToggleExpand,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDuplicate,
  onRequestRemove,
  onDirtyChange,
}: WorkloadCardProps) {
  const providerLabel = getOptionLabel(PROVIDER_OPTIONS, workload.provider);
  const taskTypeLabel = getOptionLabel(TASK_TYPE_OPTIONS, workload.taskType);
  const qualityLabel = getOptionLabel(QUALITY_OPTIONS, workload.qualityRequirement);
  const latencyLabel = getOptionLabel(LATENCY_OPTIONS, workload.latencyRequirement);

  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardHeader className="pb-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-foreground">
                {workload.name}
              </h2>
              <Badge tone="neutral">{taskTypeLabel}</Badge>
              {isEditing && <Badge tone="warning">Editing</Badge>}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span>
                <strong className="font-medium text-foreground">{providerLabel}</strong> &middot;{' '}
                <code className="rounded bg-secondary px-1.5 py-0.5 text-xs text-foreground">
                  {workload.modelName}
                </code>
              </span>
              <span>{workload.monthlyRequests.toLocaleString()} req/mo</span>
              <span>
                {workload.averageInputTokens.toLocaleString()} in /{' '}
                {workload.averageOutputTokens.toLocaleString()} out tokens
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isEditing && (
              <Button
                variant="outline"
                size="sm"
                onClick={onStartEdit}
                aria-label={`Edit ${workload.name}`}
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={onDuplicate}
              aria-label={`Duplicate ${workload.name}`}
            >
              <Copy className="h-3.5 w-3.5" />
              Duplicate
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={onRequestRemove}
              aria-label={`Remove ${workload.name}`}
              className="text-destructive hover:border-destructive/40 hover:bg-rose-50 hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </Button>
            {!isEditing && (
              <Button
                variant="ghost"
                size="sm"
                onClick={onToggleExpand}
                aria-expanded={isExpanded}
                aria-label={isExpanded ? `Collapse ${workload.name}` : `Expand ${workload.name}`}
              >
                {isExpanded ? (
                  <>
                    <ChevronUp className="h-4 w-4" />
                    Collapse
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-4 w-4" />
                    Expand
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      </CardHeader>

      {(isExpanded || isEditing) && (
        <CardContent className="border-t pt-5">
          {isEditing ? (
            <WorkloadForm
              formId={`workload-${workload.id}`}
              initialValues={workload}
              submitLabel="Save Changes"
              onSubmit={onSaveEdit}
              onCancel={onCancelEdit}
              onDirtyChange={onDirtyChange}
            />
          ) : (
            <div className="space-y-4">
              <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border bg-background p-3">
                  <dt className="text-xs font-medium text-muted-foreground">Monthly Requests</dt>
                  <dd className="mt-1 text-sm font-semibold text-foreground">
                    {workload.monthlyRequests.toLocaleString()}
                  </dd>
                </div>
                <div className="rounded-lg border bg-background p-3">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Avg Input / Output Tokens
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-foreground">
                    {workload.averageInputTokens.toLocaleString()} /{' '}
                    {workload.averageOutputTokens.toLocaleString()}
                  </dd>
                </div>
                <div className="rounded-lg border bg-background p-3">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Cacheable Input &amp; Batch
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-foreground">
                    {workload.cacheableInputPercentage}% cacheable &middot;{' '}
                    {workload.batchEligible ? 'Batch eligible' : 'Real-time'}
                  </dd>
                </div>
                <div className="rounded-lg border bg-background p-3">
                  <dt className="text-xs font-medium text-muted-foreground">
                    Quality &amp; Latency Targets
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-foreground">
                    {qualityLabel} &middot; {latencyLabel}
                  </dd>
                </div>
              </dl>

              {workload.notes.trim().length > 0 && (
                <div className="rounded-lg border bg-background p-3">
                  <p className="text-xs font-medium text-muted-foreground">Notes</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                    {workload.notes}
                  </p>
                </div>
              )}
            </div>
          )}
        </CardContent>
      )}
    </Card>
  );
}
