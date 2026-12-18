import type { EmailDeliveryStatus, PrismaClient } from '@prisma/client';
import { getPrismaClient } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import { sendLeadConfirmationEmail } from '../email/email.service';
import type {
  EmailAnalysisSummary,
  EmailSendResult,
  LeadConfirmationEmailParams,
} from '../email/email.types';
import { type CreateLeadInput, LEAD_CONSENT_TEXT } from './leads.validation';

export interface LeadSubmissionResult {
  received: true;
  duplicate: boolean;
  emailStatus: EmailDeliveryStatus;
  consentTimestamp?: string;
  message: string;
  emailNote: string;
}

function isUniqueEmailConstraintError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }
  const errObj = error as { code?: unknown };
  return errObj.code === 'P2002';
}

function extractSafeAnalysisSummary(resultSnapshot: unknown): EmailAnalysisSummary | null {
  if (typeof resultSnapshot !== 'object' || resultSnapshot === null) {
    return null;
  }
  const snap = resultSnapshot as {
    totals?: {
      workloadCount?: unknown;
      baselineMonthlyCostUsd?: unknown;
      optimizedMonthlyCostUsd?: unknown;
      monthlySavingsUsd?: unknown;
    };
  };
  if (!snap.totals || typeof snap.totals !== 'object') {
    return null;
  }
  const { workloadCount, baselineMonthlyCostUsd, optimizedMonthlyCostUsd, monthlySavingsUsd } =
    snap.totals;

  return {
    ...(typeof workloadCount === 'number' ? { workloadCount } : {}),
    ...(typeof baselineMonthlyCostUsd === 'number' ? { baselineMonthlyCostUsd } : {}),
    ...(typeof optimizedMonthlyCostUsd === 'number' ? { optimizedMonthlyCostUsd } : {}),
    ...(typeof monthlySavingsUsd === 'number' ? { monthlySavingsUsd } : {}),
  };
}

export async function submitLead(
  input: CreateLeadInput,
  deps?: {
    prisma?: PrismaClient;
    sendEmail?: (params: LeadConfirmationEmailParams) => Promise<EmailSendResult>;
  },
): Promise<LeadSubmissionResult> {
  const prisma = deps?.prisma ?? getPrismaClient();
  const sendEmail = deps?.sendEmail ?? ((p) => sendLeadConfirmationEmail(p));

  let analysisSummary: EmailAnalysisSummary | null = null;
  if (input.analysisId) {
    const analysis = await prisma.analysis.findUnique({
      where: { id: input.analysisId },
      select: { id: true, resultSnapshot: true },
    });

    if (!analysis) {
      throw new AppError('Referenced analysis could not be found.', 404, 'ANALYSIS_NOT_FOUND');
    }

    analysisSummary = extractSafeAnalysisSummary(analysis.resultSnapshot);
  }

  const consentTimestamp = new Date();
  let createdLeadId: string;

  try {
    const created = await prisma.lead.create({
      data: {
        name: input.name,
        email: input.email,
        company: input.company,
        jobTitle: input.jobTitle ?? null,
        analysisId: input.analysisId ?? null,
        consentGranted: true,
        consentText: LEAD_CONSENT_TEXT,
        consentTimestamp,
        emailStatus: 'pending',
      },
      select: { id: true },
    });
    createdLeadId = created.id;
  } catch (error) {
    if (isUniqueEmailConstraintError(error)) {
      const existing = await prisma.lead.findUnique({
        where: { email: input.email },
        select: { emailStatus: true },
      });

      return {
        received: true,
        duplicate: true,
        emailStatus: existing?.emailStatus ?? 'pending',
        message: 'We already received your inquiry and will follow up shortly.',
        emailNote: 'No duplicate record was created.',
      };
    }

    throw new AppError('Unable to save your inquiry right now.', 503, 'LEAD_STORAGE_UNAVAILABLE');
  }

  const emailResult = await sendEmail({
    toEmail: input.email,
    recipientName: input.name,
    companyName: input.company,
    analysisSummary,
  });

  const nextEmailStatus: EmailDeliveryStatus = emailResult.ok ? 'sent' : 'failed';

  // Persist email delivery status without failing the lead submission if status update errs.
  try {
    await prisma.lead.update({
      where: { id: createdLeadId },
      data: {
        emailStatus: nextEmailStatus,
        emailAttempts: emailResult.attempts,
        emailLastAttemptAt: new Date(),
        ...(emailResult.ok
          ? { emailSentAt: new Date(), emailErrorCode: null }
          : { emailErrorCode: emailResult.errorCode }),
      },
    });
  } catch {
    // Lead is already safely persisted in PostgreSQL.
  }

  if (!emailResult.ok) {
    return {
      received: true,
      duplicate: false,
      emailStatus: 'failed',
      consentTimestamp: consentTimestamp.toISOString(),
      message:
        'Your inquiry has been saved, though we could not send the confirmation email right now.',
      emailNote: 'Our team still received your inquiry; email confirmation will be retried.',
    };
  }

  return {
    received: true,
    duplicate: false,
    emailStatus: 'sent',
    consentTimestamp: consentTimestamp.toISOString(),
    message: 'Thank you. Your inquiry has been received.',
    emailNote: 'A confirmation email has been sent to your work email.',
  };
}
