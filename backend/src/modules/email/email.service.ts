import { env } from '../../config/env';
import { buildLeadConfirmationEmail } from './email.templates';
import type {
  EmailSendResult,
  LeadConfirmationEmailParams,
  TransactionalEmailProvider,
} from './email.types';
import { ResendEmailProvider } from './resendEmailProvider';

export function createEmailProviderFromEnv(): TransactionalEmailProvider | null {
  if (env.EMAIL_PROVIDER !== 'resend' || !env.EMAIL_API_KEY || !env.EMAIL_FROM_ADDRESS) {
    return null;
  }

  return new ResendEmailProvider(env.EMAIL_API_KEY, env.EMAIL_TIMEOUT_MS);
}

export function formatSenderHeader(fromName: string, fromAddress: string): string {
  const cleanName = fromName.replace(/[\r\n<>"]/g, '').trim() || 'Meterline';
  return `${cleanName} <${fromAddress}>`;
}

export async function sendLeadConfirmationEmail(
  params: LeadConfirmationEmailParams,
  options?: {
    provider?: TransactionalEmailProvider | null;
    fromHeader?: string;
    maxAttempts?: number;
  },
): Promise<EmailSendResult> {
  const provider =
    options?.provider !== undefined ? options.provider : createEmailProviderFromEnv();

  if (!provider) {
    return {
      ok: false,
      errorCode: 'EMAIL_NOT_CONFIGURED',
      retryable: false,
      attempts: 0,
    };
  }

  const fromHeader =
    options?.fromHeader ??
    (env.EMAIL_FROM_ADDRESS ? formatSenderHeader(env.EMAIL_FROM_NAME, env.EMAIL_FROM_ADDRESS) : '');

  if (!fromHeader) {
    return {
      ok: false,
      errorCode: 'EMAIL_SENDER_MISSING',
      retryable: false,
      attempts: 0,
    };
  }

  const { subject, html, text } = buildLeadConfirmationEmail(params);
  // Default to 1 attempt per atomic claim so retries are controlled & cooldown-gated in PostgreSQL.
  const maxAttempts = Math.max(1, Math.min(options?.maxAttempts ?? 1, 3));

  let lastErrorCode = 'EMAIL_SEND_FAILED';
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const result = await provider.send({
      to: params.toEmail,
      from: fromHeader,
      subject,
      html,
      text,
    });

    if (result.ok) {
      return {
        ok: true,
        messageId: result.messageId,
        attempts: attempt,
      };
    }

    lastErrorCode = result.errorCode;
    if (!result.retryable || attempt === maxAttempts) {
      return {
        ok: false,
        errorCode: lastErrorCode,
        retryable: result.retryable,
        attempts: attempt,
      };
    }
  }

  return {
    ok: false,
    errorCode: lastErrorCode,
    retryable: false,
    attempts: maxAttempts,
  };
}
