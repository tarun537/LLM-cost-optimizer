import * as React from 'react';
import { AlertCircle, HelpCircle, Loader2, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { WorkloadForm } from '@/components/workloads/WorkloadForm';
import {
  AI_INTAKE_MAX_LENGTH,
  AI_INTAKE_MIN_LENGTH,
  extractWorkloadWithAi,
  formatAiIntakeError,
} from '@/services/aiIntakeService';
import type { ExtractedWorkloadData, WorkloadFieldKey } from '@/types/aiIntake';
import type { WorkloadDraft } from '@/types/workload';
import { cn } from '@/utils/cn';
import { inputBaseClasses } from '@/components/FormField';

const FIELD_LABELS: Record<WorkloadFieldKey, string> = {
  name: 'Workload name',
  taskType: 'Task type',
  provider: 'Provider',
  modelName: 'Model name',
  monthlyRequests: 'Monthly requests',
  averageInputTokens: 'Average input tokens',
  averageOutputTokens: 'Average output tokens',
  cacheableInputPercentage: 'Cacheable input (%)',
  batchEligible: 'Batch eligible',
  qualityRequirement: 'Quality requirement',
  latencyRequirement: 'Latency requirement',
  notes: 'Notes',
};

interface AiWorkloadIntakeProps {
  onAddWorkload: (draft: WorkloadDraft) => void;
  onDirtyChange?: (isDirty: boolean) => void;
}

export function AiWorkloadIntake({ onAddWorkload, onDirtyChange }: AiWorkloadIntakeProps) {
  const [description, setDescription] = React.useState('');
  const [isExtracting, setIsExtracting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [extraction, setExtraction] = React.useState<ExtractedWorkloadData | null>(null);
  const descriptionId = React.useId();

  const trimmedLength = description.trim().length;

  const handleExtract = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    if (trimmedLength < AI_INTAKE_MIN_LENGTH) {
      setErrorMessage(
        `Please enter at least ${AI_INTAKE_MIN_LENGTH} characters describing your workload.`,
      );
      return;
    }

    if (description.length > AI_INTAKE_MAX_LENGTH) {
      setErrorMessage(`Description must be ${AI_INTAKE_MAX_LENGTH} characters or fewer.`);
      return;
    }

    setIsExtracting(true);
    try {
      const result = await extractWorkloadWithAi(description.trim());
      setExtraction(result);
    } catch (error) {
      setErrorMessage(formatAiIntakeError(error));
    } finally {
      setIsExtracting(false);
    }
  };

  const handleConfirmAdd = (draft: WorkloadDraft) => {
    onAddWorkload(draft);
    setExtraction(null);
    setDescription('');
    setErrorMessage(null);
    onDirtyChange?.(false);
  };

  const handleCancelReview = () => {
    setExtraction(null);
    onDirtyChange?.(false);
  };

  const confidencePercent = extraction ? Math.round(extraction.confidence * 100) : 0;
  const confidenceTone =
    confidencePercent >= 80 ? 'success' : confidencePercent >= 50 ? 'warning' : 'danger';

  return (
    <Card className="border-primary/25 shadow-sm">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <CardTitle>AI Workload Intake</CardTitle>
              <CardDescription>
                Describe your LLM workload in plain English to pre-fill a structured draft for your
                review.
              </CardDescription>
            </div>
          </div>
          <Badge tone="neutral">Optional &middot; Review before adding</Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        <form onSubmit={(e) => void handleExtract(e)} noValidate className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={descriptionId} className="text-sm font-medium text-foreground">
                Describe your workload
              </label>
              <span className="text-xs text-muted-foreground">
                {description.length}/{AI_INTAKE_MAX_LENGTH} characters
              </span>
            </div>

            <textarea
              id={descriptionId}
              rows={4}
              maxLength={AI_INTAKE_MAX_LENGTH}
              value={description}
              disabled={isExtracting}
              onChange={(e) => {
                setDescription(e.target.value);
                if (errorMessage) {
                  setErrorMessage(null);
                }
              }}
              placeholder="Example: We receive around 200,000 customer support requests each month. Each request contains approximately 1,500 input tokens and produces around 300 output tokens. We currently use GPT-4o. Around 40% of the input is repeated context and could potentially be cached. Responses should be returned within two seconds. We require high-quality answers."
              className={cn(
                inputBaseClasses,
                'h-auto min-h-[104px] resize-y py-2.5 leading-relaxed',
              )}
            />
            <p className="text-xs text-muted-foreground">
              AI extracts workload parameters only—never pricing or savings. Missing fields use
              conservative defaults for you to review and edit.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{errorMessage}</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button type="submit" variant="primary" disabled={isExtracting}>
              {isExtracting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Extracting Workload...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  Extract Workload with AI
                </>
              )}
            </Button>

            {description.length > 0 && !isExtracting && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDescription('');
                  setErrorMessage(null);
                }}
              >
                Clear description
              </Button>
            )}
          </div>
        </form>

        {extraction && (
          <div className="space-y-5 rounded-xl border bg-background p-4 sm:p-6">
            <div className="space-y-3 border-b pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-foreground">
                  Review Extracted Workload Draft
                </h3>
                <Badge tone={confidenceTone}>Extraction confidence: {confidencePercent}%</Badge>
              </div>

              {extraction.missingFields.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">
                    Missing fields (conservative defaults applied—please verify):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {extraction.missingFields.map((field) => (
                      <Badge key={field} tone="warning">
                        {FIELD_LABELS[field]}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {extraction.uncertainFields.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-muted-foreground">Uncertain fields:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {extraction.uncertainFields.map((field) => (
                      <Badge key={field} tone="neutral">
                        {FIELD_LABELS[field]}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {extraction.clarificationQuestions.length > 0 && (
                <div className="rounded-lg border bg-card p-3">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <HelpCircle className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    Clarification questions
                  </div>
                  <ul className="list-disc space-y-1 pl-5 text-xs text-muted-foreground">
                    {extraction.clarificationQuestions.map((question, idx) => (
                      <li key={idx}>{question}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <WorkloadForm
              formId="ai-extracted-workload"
              initialValues={extraction.workload}
              submitLabel="Add Workload"
              onSubmit={handleConfirmAdd}
              onCancel={handleCancelReview}
              onDirtyChange={onDirtyChange}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
