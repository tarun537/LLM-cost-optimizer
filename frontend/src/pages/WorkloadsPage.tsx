import * as React from 'react';
import { AlertCircle, ArrowRight, Layers, Plus, Trash2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { EmptyState } from '@/components/EmptyState';
import { LoadingState } from '@/components/LoadingState';
import { PageHeader } from '@/components/PageHeader';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { AiWorkloadIntake } from '@/components/workloads/AiWorkloadIntake';
import { WorkloadCard } from '@/components/workloads/WorkloadCard';
import { WorkloadForm } from '@/components/workloads/WorkloadForm';
import { useWorkloads } from '@/hooks/useWorkloads';
import type { Workload, WorkloadDraft } from '@/types/workload';

export function WorkloadsPage() {
  const {
    workloads,
    isHydrated,
    storageRecovered,
    dismissStorageWarning,
    addWorkload,
    updateWorkload,
    duplicateWorkload,
    removeWorkload,
    clearAllWorkloads,
    hasUnsavedEdits,
    setFormDirtyState,
  } = useWorkloads();

  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const editParamId = searchParams.get('edit');

  const [isAdding, setIsAdding] = React.useState(false);
  const [expandedIds, setExpandedIds] = React.useState<Record<string, boolean>>({});
  const [editingIds, setEditingIds] = React.useState<Record<string, boolean>>({});
  const [workloadToRemove, setWorkloadToRemove] = React.useState<Workload | null>(null);
  const [confirmClearAllOpen, setConfirmClearAllOpen] = React.useState(false);
  const [confirmNavigateReviewOpen, setConfirmNavigateReviewOpen] = React.useState(false);

  React.useEffect(() => {
    if (!editParamId) {
      return;
    }
    const exists = workloads.some((item) => item.id === editParamId);
    if (exists) {
      setExpandedIds((prev) => ({ ...prev, [editParamId]: true }));
      setEditingIds((prev) => ({ ...prev, [editParamId]: true }));
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('edit');
    setSearchParams(nextParams, { replace: true });
  }, [editParamId, workloads, searchParams, setSearchParams]);

  if (!isHydrated) {
    return <LoadingState label="Restoring saved workloads..." />;
  }

  const handleAddSubmit = (draft: WorkloadDraft) => {
    const created = addWorkload(draft);
    setIsAdding(false);
    setFormDirtyState('new-workload', false);
    setExpandedIds((prev) => ({ ...prev, [created.id]: true }));
  };

  const handleSaveEdit = (id: string, draft: WorkloadDraft) => {
    updateWorkload(id, draft);
    setEditingIds((prev) => ({ ...prev, [id]: false }));
    setFormDirtyState(`edit-${id}`, false);
    setExpandedIds((prev) => ({ ...prev, [id]: true }));
  };

  const handleDuplicate = (id: string) => {
    const copy = duplicateWorkload(id);
    if (copy) {
      setExpandedIds((prev) => ({ ...prev, [copy.id]: true }));
    }
  };

  const handleReviewClick = () => {
    if (hasUnsavedEdits) {
      setConfirmNavigateReviewOpen(true);
      return;
    }
    navigate('/workloads/review');
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Step 1 of 2 — Workload Intake"
        title="Tell us about your AI workloads"
        description="Add the LLM-powered tasks your business currently runs. We'll use this information to understand your existing API spending."
        actions={
          <>
            <Button variant="primary" onClick={() => setIsAdding(true)} disabled={isAdding}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Workload
            </Button>
            {workloads.length > 0 && (
              <>
                <Button variant="outline" onClick={handleReviewClick}>
                  Review Workloads
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => setConfirmClearAllOpen(true)}
                  className="text-destructive hover:bg-rose-50 hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Clear All
                </Button>
              </>
            )}
          </>
        }
      />

      {storageRecovered && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              Malformed saved workload data in browser storage was safely ignored to protect the
              application state.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={dismissStorageWarning}>
            Dismiss
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Badge tone="neutral">
            Total workloads: <strong className="font-semibold">{workloads.length}</strong>
          </Badge>
          {hasUnsavedEdits && <Badge tone="warning">Unsaved edits in progress</Badge>}
        </div>

        {workloads.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Saved automatically to your browser&apos;s local storage.
          </p>
        )}
      </div>

      {isAdding && (
        <Card className="border-primary/40 shadow-md">
          <CardHeader>
            <CardTitle>New Workload</CardTitle>
            <CardDescription>
              Describe a single AI task or endpoint, its monthly request volume, and token averages.
            </CardDescription>
          </CardHeader>
          <CardContent className="border-t pt-5">
            <WorkloadForm
              formId="new-workload"
              submitLabel="Save Workload"
              onSubmit={handleAddSubmit}
              onCancel={() => {
                setIsAdding(false);
                setFormDirtyState('new-workload', false);
              }}
              onDirtyChange={(dirty) => setFormDirtyState('new-workload', dirty)}
            />
          </CardContent>
        </Card>
      )}

      <AiWorkloadIntake
        onAddWorkload={(draft) => {
          const created = addWorkload(draft);
          setExpandedIds((prev) => ({ ...prev, [created.id]: true }));
        }}
        onDirtyChange={(dirty) => setFormDirtyState('ai-extracted-workload', dirty)}
      />

      {workloads.length === 0 && !isAdding ? (
        <EmptyState
          icon={Layers}
          title="No AI workloads added yet"
          description="Add your first LLM-powered task—such as customer support, summarization, or data extraction—to start building an accurate usage profile."
          action={
            <Button variant="primary" size="lg" onClick={() => setIsAdding(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Workload
            </Button>
          }
        />
      ) : (
        <div className="space-y-4">
          {workloads.map((workload) => (
            <WorkloadCard
              key={workload.id}
              workload={workload}
              isExpanded={Boolean(expandedIds[workload.id])}
              isEditing={Boolean(editingIds[workload.id])}
              onToggleExpand={() =>
                setExpandedIds((prev) => ({ ...prev, [workload.id]: !prev[workload.id] }))
              }
              onStartEdit={() => {
                setExpandedIds((prev) => ({ ...prev, [workload.id]: true }));
                setEditingIds((prev) => ({ ...prev, [workload.id]: true }));
              }}
              onCancelEdit={() => {
                setEditingIds((prev) => ({ ...prev, [workload.id]: false }));
                setFormDirtyState(`edit-${workload.id}`, false);
              }}
              onSaveEdit={(draft) => handleSaveEdit(workload.id, draft)}
              onDuplicate={() => handleDuplicate(workload.id)}
              onRequestRemove={() => setWorkloadToRemove(workload)}
              onDirtyChange={(dirty) => setFormDirtyState(`edit-${workload.id}`, dirty)}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={workloadToRemove !== null}
        title="Remove workload?"
        description={
          workloadToRemove
            ? `Are you sure you want to remove "${workloadToRemove.name}"? This action cannot be undone.`
            : ''
        }
        confirmLabel="Remove Workload"
        cancelLabel="Keep Workload"
        tone="danger"
        onConfirm={() => {
          if (workloadToRemove) {
            removeWorkload(workloadToRemove.id);
          }
          setWorkloadToRemove(null);
        }}
        onCancel={() => setWorkloadToRemove(null)}
      />

      <ConfirmDialog
        open={confirmClearAllOpen}
        title="Clear all saved workloads?"
        description={`This will permanently remove all ${workloads.length} workload${
          workloads.length === 1 ? '' : 's'
        } from your browser storage.`}
        confirmLabel="Clear All"
        cancelLabel="Cancel"
        tone="danger"
        onConfirm={() => {
          clearAllWorkloads();
          setIsAdding(false);
          setEditingIds({});
          setExpandedIds({});
          setConfirmClearAllOpen(false);
        }}
        onCancel={() => setConfirmClearAllOpen(false)}
      />

      <ConfirmDialog
        open={confirmNavigateReviewOpen}
        title="Leave with unsaved workload edits?"
        description="You have unsaved changes in an open workload form. Continuing to the review page will discard those unsaved edits."
        confirmLabel="Discard & Review"
        cancelLabel="Stay & Save"
        tone="danger"
        onConfirm={() => {
          setConfirmNavigateReviewOpen(false);
          navigate('/workloads/review');
        }}
        onCancel={() => setConfirmNavigateReviewOpen(false)}
      />
    </div>
  );
}
