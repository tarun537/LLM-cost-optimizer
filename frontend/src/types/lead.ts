export interface LeadSubmissionPayload {
  name: string;
  email: string;
  company: string;
  jobTitle?: string;
  consent: true;
  analysisId?: string;
}

export type RetryUnavailableReason =
  'already_sent' | 'attempt_in_progress' | 'cooldown_active' | 'max_attempts_reached' | null;

export interface LeadSubmissionResultData {
  received: boolean;
  duplicate: boolean;
  retryAttempted?: boolean;
  retryUnavailableReason?: RetryUnavailableReason;
  emailStatus: 'pending' | 'sent' | 'failed';
  consentTimestamp?: string;
  emailNote: string;
}

export interface LeadSubmissionSuccessResponse {
  success: true;
  message: string;
  data: LeadSubmissionResultData;
  timestamp: string;
}
