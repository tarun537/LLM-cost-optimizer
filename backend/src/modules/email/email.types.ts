export interface EmailAnalysisSummary {
  workloadCount?: number;
  baselineMonthlyCostUsd?: number;
  optimizedMonthlyCostUsd?: number;
  monthlySavingsUsd?: number;
}

export interface LeadConfirmationEmailParams {
  toEmail: string;
  recipientName: string;
  companyName: string;
  analysisSummary?: EmailAnalysisSummary | null;
}

export interface SendEmailPayload {
  to: string;
  from: string;
  subject: string;
  html: string;
  text: string;
}

export type ProviderSendResult =
  | {
      ok: true;
      messageId?: string;
    }
  | {
      ok: false;
      errorCode: string;
      retryable: boolean;
    };

export type EmailSendResult =
  | {
      ok: true;
      messageId?: string;
      attempts: number;
    }
  | {
      ok: false;
      errorCode: string;
      retryable: boolean;
      attempts: number;
    };

export interface TransactionalEmailProvider {
  readonly name: string;
  send(payload: SendEmailPayload): Promise<ProviderSendResult>;
}
