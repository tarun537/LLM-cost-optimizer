import { Resend } from 'resend';
import type {
  ProviderSendResult,
  SendEmailPayload,
  TransactionalEmailProvider,
} from './email.types';

export class ResendEmailProvider implements TransactionalEmailProvider {
  readonly name = 'resend';
  private readonly client: Resend;
  private readonly timeoutMs: number;

  constructor(apiKey: string, timeoutMs: number) {
    this.client = new Resend(apiKey);
    this.timeoutMs = timeoutMs;
  }

  async send(payload: SendEmailPayload): Promise<ProviderSendResult> {
    let timeoutHandle: ReturnType<typeof setTimeout> | undefined;

    try {
      const sendPromise = this.client.emails.send({
        from: payload.from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      });

      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timeoutHandle = setTimeout(() => {
          reject(new Error('EMAIL_TIMEOUT'));
        }, this.timeoutMs);
      });

      const response = await Promise.race([sendPromise, timeoutPromise]);

      if (response.error) {
        const statusCode = (response.error as { statusCode?: number }).statusCode;
        const retryable =
          typeof statusCode === 'number' && (statusCode >= 500 || statusCode === 429);
        return {
          ok: false,
          errorCode: response.error.name
            ? `RESEND_${response.error.name.toUpperCase()}`
            : 'RESEND_ERROR',
          retryable,
        };
      }

      return {
        ok: true,
        messageId: response.data?.id,
      };
    } catch (error) {
      const isTimeout = error instanceof Error && error.message === 'EMAIL_TIMEOUT';
      return {
        ok: false,
        errorCode: isTimeout ? 'EMAIL_TIMEOUT' : 'EMAIL_NETWORK_ERROR',
        // Do not immediately auto-retry ambiguous timeouts; provider may have accepted the request.
        retryable: !isTimeout,
      };
    } finally {
      if (timeoutHandle !== undefined) {
        clearTimeout(timeoutHandle);
      }
    }
  }
}
