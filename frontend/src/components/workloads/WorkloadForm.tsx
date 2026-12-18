import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { FormField, inputBaseClasses } from '@/components/FormField';
import { Button } from '@/components/ui/Button';
import { LatencySelect } from '@/components/workloads/LatencySelect';
import { ProviderSelect } from '@/components/workloads/ProviderSelect';
import { QualitySelect } from '@/components/workloads/QualitySelect';
import { TaskTypeSelect } from '@/components/workloads/TaskTypeSelect';
import { type WorkloadFormValues, workloadDraftSchema } from '@/features/workloads/workloadSchema';
import type { WorkloadDraft } from '@/types/workload';
import { cn } from '@/utils/cn';
import { DEFAULT_WORKLOAD_DRAFT, NOTES_MAX_LENGTH } from '@/utils/workloadOptions';

interface WorkloadFormProps {
  formId: string;
  initialValues?: WorkloadDraft;
  submitLabel?: string;
  onSubmit: (values: WorkloadDraft) => void;
  onCancel?: () => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export function WorkloadForm({
  formId,
  initialValues,
  submitLabel = 'Save Workload',
  onSubmit,
  onCancel,
  onDirtyChange,
}: WorkloadFormProps) {
  const [confirmDiscardOpen, setConfirmDiscardOpen] = React.useState(false);

  const defaultValues = React.useMemo<WorkloadFormValues>(
    () => ({
      ...DEFAULT_WORKLOAD_DRAFT,
      ...initialValues,
      notes: initialValues?.notes ?? '',
    }),
    [initialValues],
  );

  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isDirty },
  } = useForm<WorkloadFormValues>({
    resolver: zodResolver(workloadDraftSchema),
    defaultValues,
    mode: 'onBlur',
  });

  React.useEffect(() => {
    onDirtyChange?.(isDirty);
    return () => {
      onDirtyChange?.(false);
    };
  }, [isDirty, onDirtyChange]);

  const notesValue = watch('notes') ?? '';

  const handleFormSubmit = handleSubmit((values) => {
    onSubmit(values);
  });

  const handleCancelClick = () => {
    if (isDirty) {
      setConfirmDiscardOpen(true);
      return;
    }
    onCancel?.();
  };

  return (
    <>
      <form onSubmit={handleFormSubmit} noValidate className="space-y-6">
        <div className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Basic Information &amp; Model
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id={`${formId}-name`}
              label="Workload name"
              required
              description="A clear label for the feature or pipeline (e.g., Support Ticket Triage)."
              error={errors.name?.message}
            >
              <input
                id={`${formId}-name`}
                type="text"
                placeholder="e.g., Support Ticket Triage"
                aria-invalid={errors.name ? 'true' : undefined}
                className={cn(
                  inputBaseClasses,
                  errors.name && 'border-destructive focus-visible:ring-destructive',
                )}
                {...register('name')}
              />
            </FormField>

            <FormField
              id={`${formId}-taskType`}
              label="Task type"
              required
              description="Primary capability this workload performs."
              error={errors.taskType?.message}
            >
              <TaskTypeSelect
                id={`${formId}-taskType`}
                hasError={Boolean(errors.taskType)}
                {...register('taskType')}
              />
            </FormField>

            <FormField
              id={`${formId}-provider`}
              label="Provider"
              required
              description="Current API vendor or hosting environment."
              error={errors.provider?.message}
            >
              <ProviderSelect
                id={`${formId}-provider`}
                hasError={Boolean(errors.provider)}
                {...register('provider')}
              />
            </FormField>

            <FormField
              id={`${formId}-modelName`}
              label="Model name"
              required
              description="Enter your exact model identifier (e.g., gpt-4o, claude-3-7-sonnet, gemini-2.5-pro)."
              error={errors.modelName?.message}
            >
              <input
                id={`${formId}-modelName`}
                type="text"
                placeholder="e.g., gpt-4o"
                aria-invalid={errors.modelName ? 'true' : undefined}
                className={cn(
                  inputBaseClasses,
                  errors.modelName && 'border-destructive focus-visible:ring-destructive',
                )}
                {...register('modelName')}
              />
            </FormField>
          </div>
        </div>

        <div className="space-y-4 border-t pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Usage Information
          </h3>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <FormField
              id={`${formId}-monthlyRequests`}
              label="Monthly requests"
              required
              description="Total API calls executed per month."
              error={errors.monthlyRequests?.message}
            >
              <input
                id={`${formId}-monthlyRequests`}
                type="number"
                min={1}
                step={1}
                aria-invalid={errors.monthlyRequests ? 'true' : undefined}
                className={cn(
                  inputBaseClasses,
                  errors.monthlyRequests && 'border-destructive focus-visible:ring-destructive',
                )}
                {...register('monthlyRequests', { valueAsNumber: true })}
              />
            </FormField>

            <FormField
              id={`${formId}-averageInputTokens`}
              label="Avg input tokens / req"
              required
              description="System prompt, instructions, and retrieved context."
              error={errors.averageInputTokens?.message}
            >
              <input
                id={`${formId}-averageInputTokens`}
                type="number"
                min={1}
                step={1}
                aria-invalid={errors.averageInputTokens ? 'true' : undefined}
                className={cn(
                  inputBaseClasses,
                  errors.averageInputTokens && 'border-destructive focus-visible:ring-destructive',
                )}
                {...register('averageInputTokens', { valueAsNumber: true })}
              />
            </FormField>

            <FormField
              id={`${formId}-averageOutputTokens`}
              label="Avg output tokens / req"
              required
              description="Completion tokens generated per response."
              error={errors.averageOutputTokens?.message}
            >
              <input
                id={`${formId}-averageOutputTokens`}
                type="number"
                min={1}
                step={1}
                aria-invalid={errors.averageOutputTokens ? 'true' : undefined}
                className={cn(
                  inputBaseClasses,
                  errors.averageOutputTokens && 'border-destructive focus-visible:ring-destructive',
                )}
                {...register('averageOutputTokens', { valueAsNumber: true })}
              />
            </FormField>

            <FormField
              id={`${formId}-cacheableInputPercentage`}
              label="Cacheable input (%)"
              description="Share of prompt prefix repeated across calls (0–100)."
              error={errors.cacheableInputPercentage?.message}
            >
              <input
                id={`${formId}-cacheableInputPercentage`}
                type="number"
                min={0}
                max={100}
                step={1}
                aria-invalid={errors.cacheableInputPercentage ? 'true' : undefined}
                className={cn(
                  inputBaseClasses,
                  errors.cacheableInputPercentage &&
                    'border-destructive focus-visible:ring-destructive',
                )}
                {...register('cacheableInputPercentage', { valueAsNumber: true })}
              />
            </FormField>
          </div>
        </div>

        <div className="space-y-4 border-t pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Optimization Eligibility
          </h3>
          <div className="grid gap-4 sm:grid-cols-3">
            <FormField
              id={`${formId}-qualityRequirement`}
              label="Quality requirement"
              required
              description="Minimum output quality tier required."
              error={errors.qualityRequirement?.message}
            >
              <QualitySelect
                id={`${formId}-qualityRequirement`}
                hasError={Boolean(errors.qualityRequirement)}
                {...register('qualityRequirement')}
              />
            </FormField>

            <FormField
              id={`${formId}-latencyRequirement`}
              label="Latency requirement"
              required
              description="Maximum acceptable response time."
              error={errors.latencyRequirement?.message}
            >
              <LatencySelect
                id={`${formId}-latencyRequirement`}
                hasError={Boolean(errors.latencyRequirement)}
                {...register('latencyRequirement')}
              />
            </FormField>

            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-foreground">Batch eligible</span>
              <Controller
                name="batchEligible"
                control={control}
                render={({ field }) => (
                  <div className="flex h-10 items-center justify-between rounded-md border border-input bg-background px-3">
                    <span className="text-sm text-foreground">
                      {field.value ? 'Yes (Async batching OK)' : 'No (Real-time required)'}
                    </span>
                    <button
                      id={`${formId}-batchEligible`}
                      type="button"
                      role="switch"
                      aria-checked={field.value}
                      aria-label="Batch eligible"
                      onClick={() => field.onChange(!field.value)}
                      className={cn(
                        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1',
                        field.value ? 'bg-primary' : 'bg-slate-300',
                      )}
                    >
                      <span
                        className={cn(
                          'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform',
                          field.value ? 'translate-x-5' : 'translate-x-0',
                        )}
                      />
                    </button>
                  </div>
                )}
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                Whether requests can run asynchronously via 24h batch APIs.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-4 border-t pt-5">
          <FormField
            id={`${formId}-notes`}
            label="Additional notes"
            description={`Optional context about constraints, compliance, or fallback behavior (${notesValue.length}/${NOTES_MAX_LENGTH} characters).`}
            error={errors.notes?.message}
          >
            <textarea
              id={`${formId}-notes`}
              rows={3}
              maxLength={NOTES_MAX_LENGTH}
              placeholder="e.g., Strict JSON schema required; PII redaction happens upstream."
              aria-invalid={errors.notes ? 'true' : undefined}
              className={cn(
                inputBaseClasses,
                'h-auto min-h-[84px] resize-y py-2',
                errors.notes && 'border-destructive focus-visible:ring-destructive',
              )}
              {...register('notes')}
            />
          </FormField>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-end">
          {onCancel && (
            <Button variant="outline" onClick={handleCancelClick}>
              Cancel
            </Button>
          )}
          <Button type="submit" variant="primary">
            {submitLabel}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmDiscardOpen}
        title="Discard unsaved changes?"
        description="You have unsaved changes in this workload form. Discarding will revert your edits."
        confirmLabel="Discard Changes"
        cancelLabel="Keep Editing"
        tone="danger"
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          onDirtyChange?.(false);
          onCancel?.();
        }}
        onCancel={() => setConfirmDiscardOpen(false)}
      />
    </>
  );
}
