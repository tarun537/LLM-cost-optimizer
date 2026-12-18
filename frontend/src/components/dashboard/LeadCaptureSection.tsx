import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Loader2, Mail } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import {
  LEAD_CONSENT_LABEL,
  type LeadFormValues,
  leadFormSchema,
} from '@/features/leads/leadSchema';
import { formatLeadError, submitLeadInquiry } from '@/services/leadService';
import type { LeadSubmissionResultData } from '@/types/lead';

export function LeadCaptureSection() {
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = React.useState<{
    message: string;
    data: LeadSubmissionResultData;
  } | null>(null);
  const submittingRef = React.useRef(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LeadFormValues>({
    resolver: zodResolver(leadFormSchema),
    defaultValues: {
      name: '',
      email: '',
      company: '',
      jobTitle: '',
      consent: false,
    },
  });

  const onSubmit = async (values: LeadFormValues) => {
    if (submittingRef.current || submitSuccess) {
      return;
    }

    submittingRef.current = true;
    setSubmitError(null);

    try {
      const result = await submitLeadInquiry({
        name: values.name.trim(),
        email: values.email.trim(),
        company: values.company.trim(),
        ...(values.jobTitle && values.jobTitle.trim().length > 0
          ? { jobTitle: values.jobTitle.trim() }
          : {}),
        consent: true,
      });
      setSubmitSuccess(result);
    } catch (error) {
      setSubmitError(formatLeadError(error));
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <section aria-labelledby="lead-capture-heading">
      <Card className="border-primary/20 bg-card shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-primary" aria-hidden="true" />
            <CardTitle id="lead-capture-heading">Want help reducing your LLM costs?</CardTitle>
          </div>
          <CardDescription>
            Request a follow-up from the Meterline team to review your optimization opportunities,
            evaluate cross-provider quality trade-offs, and plan implementation. Submitting an
            inquiry does not guarantee specific savings.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {submitSuccess ? (
            <div
              role="status"
              className={
                submitSuccess.data.emailStatus === 'failed'
                  ? 'rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 space-y-1'
                  : 'rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950 space-y-1'
              }
            >
              <div className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{submitSuccess.message}</span>
              </div>
              <p className="text-xs opacity-90">{submitSuccess.data.emailNote}</p>
            </div>
          ) : (
            <form noValidate onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4">
              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p>{submitError}</p>
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label htmlFor="lead-name" className="text-sm font-medium text-foreground">
                    Full name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="lead-name"
                    type="text"
                    autoComplete="name"
                    disabled={isSubmitting}
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={errors.name ? 'lead-name-error' : undefined}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
                    placeholder="Jane Doe"
                    {...register('name')}
                  />
                  {errors.name && (
                    <p id="lead-name-error" className="text-xs text-rose-600">
                      {errors.name.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lead-email" className="text-sm font-medium text-foreground">
                    Work email <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="lead-email"
                    type="email"
                    autoComplete="email"
                    disabled={isSubmitting}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? 'lead-email-error' : undefined}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
                    placeholder="jane@company.com"
                    {...register('email')}
                  />
                  {errors.email && (
                    <p id="lead-email-error" className="text-xs text-rose-600">
                      {errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lead-company" className="text-sm font-medium text-foreground">
                    Company name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    id="lead-company"
                    type="text"
                    autoComplete="organization"
                    disabled={isSubmitting}
                    aria-invalid={Boolean(errors.company)}
                    aria-describedby={errors.company ? 'lead-company-error' : undefined}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
                    placeholder="Acme Corp"
                    {...register('company')}
                  />
                  {errors.company && (
                    <p id="lead-company-error" className="text-xs text-rose-600">
                      {errors.company.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lead-job-title" className="text-sm font-medium text-foreground">
                    Job title <span className="text-xs text-muted-foreground">(optional)</span>
                  </label>
                  <input
                    id="lead-job-title"
                    type="text"
                    autoComplete="organization-title"
                    disabled={isSubmitting}
                    aria-invalid={Boolean(errors.jobTitle)}
                    aria-describedby={errors.jobTitle ? 'lead-job-title-error' : undefined}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-sm focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50"
                    placeholder="VP of Engineering"
                    {...register('jobTitle')}
                  />
                  {errors.jobTitle && (
                    <p id="lead-job-title-error" className="text-xs text-rose-600">
                      {errors.jobTitle.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-start gap-2.5">
                  <input
                    id="lead-consent"
                    type="checkbox"
                    disabled={isSubmitting}
                    aria-invalid={Boolean(errors.consent)}
                    aria-describedby={errors.consent ? 'lead-consent-error' : undefined}
                    className="mt-1 h-4 w-4 rounded border-input text-primary focus:ring-2 focus:ring-ring"
                    {...register('consent')}
                  />
                  <label
                    htmlFor="lead-consent"
                    className="text-xs leading-relaxed text-muted-foreground"
                  >
                    {LEAD_CONSENT_LABEL}
                  </label>
                </div>
                {errors.consent && (
                  <p id="lead-consent-error" className="text-xs text-rose-600">
                    {errors.consent.message}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <p className="text-xs text-muted-foreground">
                  We send a confirmation email and never share your inquiry publicly.
                </p>
                <Button type="submit" variant="primary" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Submitting Inquiry...
                    </>
                  ) : (
                    'Request Cost Optimization Follow-Up'
                  )}
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
