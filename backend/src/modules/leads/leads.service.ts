import type { EmailDeliveryStatus, PrismaClient } from '@prisma/client';
import { env } from '../../config/env';
import { getPrismaClient } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import { sendLeadConfirmationEmail } from '../email/email.service';
import type {
  EmailAnalysisSummary,
  EmailSendResult,
  LeadConfirmationEmailParams,
} from '../email/email.types';
import { type CreateLeadInput, LEAD_CONSENT_TEXT } from './leads.validation';

export type RetryUnavailableReason =
  'already_sent' | 'attempt_in_progress' | 'cooldown_active' | 'max_attempts_reached' | null;

export interface LeadSubmissionResult {
  received: true;
  duplicate: boolean;
  retryAttempted: boolean;
  retryUnavailableReason: RetryUnavailableReason;
  emailStatus: EmailDeliveryStatus;
  consentTimestamp?: string;
  message: string;
  emailNote: string;
}

export interface LeadRetryConfig {
  retryCooldownMs?: number;
  maxAttempts?: number;
  emailTimeoutMs?: number;
  pendingGraceMs?: number;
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

async function loadAnalysisSummary(
  prisma: PrismaClient,
  analysisId: string | null | undefined,
  requireExistence: boolean,
): Promise<EmailAnalysisSummary | null> {
  if (!analysisId) {
    return null;
  }

  const analysis = await prisma.analysis.findUnique({
    where: { id: analysisId },
    select: { id: true, resultSnapshot: true },
  });

  if (!analysis) {
    if (requireExistence) {
      throw new AppError('Referenced analysis could not be found.', 404, 'ANALYSIS_NOT_FOUND');
    }
    return null;
  }

  return extractSafeAnalysisSummary(analysis.resultSnapshot);
}

async function finalizeEmailAttempt(params: {
  prisma: PrismaClient;
  leadId: string;
  emailResult: EmailSendResult;
}): Promise<EmailDeliveryStatus> {
  const nextStatus: EmailDeliveryStatus = params.emailResult.ok ? 'sent' : 'failed';

  try {
    await params.prisma.lead.update({
      where: { id: params.leadId },
      data: {
        emailStatus: nextStatus,
        emailLastAttemptAt: new Date(),
        ...(params.emailResult.ok
          ? { emailSentAt: new Date(), emailErrorCode: null }
          : { emailErrorCode: params.emailResult.errorCode }),
      },
    });
  } catch {
    // Lead is already safely persisted in PostgreSQL.
  }

  return nextStatus;
}

export async function submitLead(
  input: CreateLeadInput,
  deps?: {
    prisma?: PrismaClient;
    sendEmail?: (params: LeadConfirmationEmailParams) => Promise<EmailSendResult>;
    now?: () => Date;
    retryConfig?: LeadRetryConfig;
  },
): Promise<LeadSubmissionResult> {
  const prisma = deps?.prisma ?? getPrismaClient();
  const sendEmail = deps?.sendEmail ?? ((p) => sendLeadConfirmationEmail(p));
  const nowFn = deps?.now ?? (() => new Date());

  const retryCooldownMs = deps?.retryConfig?.retryCooldownMs ?? env.EMAIL_RETRY_COOLDOWN_MS;
  const maxAttempts = deps?.retryConfig?.maxAttempts ?? env.EMAIL_MAX_ATTEMPTS;
  const emailTimeoutMs = deps?.retryConfig?.emailTimeoutMs ?? env.EMAIL_TIMEOUT_MS;
  const pendingGraceMs = deps?.retryConfig?.pendingGraceMs ?? env.EMAIL_PENDING_GRACE_MS;

  const analysisSummary = await loadAnalysisSummary(prisma, input.analysisId, true);
  const consentTimestamp = nowFn();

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
        emailAttempts: 1,
        emailLastAttemptAt: consentTimestamp,
      },
      select: { id: true },
    });

    const emailResult = await sendEmail({
      toEmail: input.email,
      recipientName: input.name,
      companyName: input.company,
      analysisSummary,
    });

    const nextStatus = await finalizeEmailAttempt({
      prisma,
      leadId: created.id,
      emailResult,
    });

    if (nextStatus === 'failed') {
      return {
        received: true,
        duplicate: false,
        retryAttempted: false,
        retryUnavailableReason: null,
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
      retryAttempted: false,
      retryUnavailableReason: null,
      emailStatus: 'sent',
      consentTimestamp: consentTimestamp.toISOString(),
      message: 'Thank you. Your inquiry has been received.',
      emailNote: 'A confirmation email has been sent to your work email.',
    };
  } catch (error) {
    if (!isUniqueEmailConstraintError(error)) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Unable to save your inquiry right now.', 503, 'LEAD_STORAGE_UNAVAILABLE');
    }
  }

  // Duplicate email detected: attempt an atomic conditional retry claim without overwriting
  // any stored customer profile fields or consent metadata.
  const attemptTime = nowFn();
  const cooldownCutoff = new Date(attemptTime.getTime() - retryCooldownMs);
  const stalePendingCutoff = new Date(attemptTime.getTime() - (emailTimeoutMs + pendingGraceMs));

  const claim = await prisma.lead.updateMany({
    where: {
      email: input.email,
      emailAttempts: { lt: maxAttempts },
      OR: [
        {
          emailStatus: 'failed',
          OR: [{ emailLastAttemptAt: null }, { emailLastAttemptAt: { lte: cooldownCutoff } }],
        },
        {
          emailStatus: 'pending',
          OR: [{ emailLastAttemptAt: null }, { emailLastAttemptAt: { lte: stalePendingCutoff } }],
        },
      ],
    },
    data: {
      emailStatus: 'pending',
      emailAttempts: { increment: 1 },
      emailLastAttemptAt: attemptTime,
      emailErrorCode: null,
    },
  });

  if (claim.count === 1) {
    const claimedLead = await prisma.lead.findUnique({
      where: { email: input.email },
      select: { id: true, name: true, company: true, analysisId: true },
    });

    if (claimedLead) {
      const storedSummary = await loadAnalysisSummary(prisma, claimedLead.analysisId, false);
      const retryEmailResult = await sendEmail({
        toEmail: input.email,
        recipientName: claimedLead.name,
        companyName: claimedLead.company,
        analysisSummary: storedSummary,
      });

      const finalStatus = await finalizeEmailAttempt({
        prisma,
        leadId: claimedLead.id,
        emailResult: retryEmailResult,
      });

      if (finalStatus === 'sent') {
        return {
          received: true,
          duplicate: true,
          retryAttempted: true,
          retryUnavailableReason: null,
          emailStatus: 'sent',
          message: 'Your inquiry is saved and the confirmation email has been sent.',
          emailNote: 'No duplicate record was created.',
        };
      }

      return {
        received: true,
        duplicate: true,
        retryAttempted: true,
        retryUnavailableReason: null,
        emailStatus: 'failed',
        message: 'Your inquiry is saved, but the confirmation email could not be delivered yet.',
        emailNote: 'Our team still has your inquiry; email delivery can be retried after cooldown.',
      };
    }
  }

  // Claim did not succeed: inspect minimal status fields to return safe, accurate guidance.
  const existing = await prisma.lead.findUnique({
    where: { email: input.email },
    select: { emailStatus: true, emailAttempts: true },
  });

  const currentStatus: EmailDeliveryStatus = existing?.emailStatus ?? 'pending';
  const currentAttempts = existing?.emailAttempts ?? 0;

  if (currentStatus === 'sent') {
    return {
      received: true,
      duplicate: true,
      retryAttempted: false,
      retryUnavailableReason: 'already_sent',
      emailStatus: 'sent',
      message: 'Your inquiry has already been received, and the confirmation email was sent.',
      emailNote: 'No duplicate record or duplicate email was created.',
    };
  }

  const unavailableReason: RetryUnavailableReason =
    currentAttempts >= maxAttempts
      ? 'max_attempts_reached'
      : currentStatus === 'pending'
        ? 'attempt_in_progress'
        : 'cooldown_active';

  return {
    received: true,
    duplicate: true,
    retryAttempted: false,
    retryUnavailableReason: unavailableReason,
    emailStatus: currentStatus,
    message: 'Your inquiry is saved. Email delivery will be retried when available.',
    emailNote:
      unavailableReason === 'max_attempts_reached'
        ? 'Maximum automatic email attempts reached; our team still received your inquiry.'
        : 'No duplicate record was created.',
  };
}
