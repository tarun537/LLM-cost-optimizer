export interface LeadSubmissionPayload {
  name: string;
  email: string;
  company: string;
  jobTitle?: string;
  consent: true;
  analysisId?: string;
}

export interface LeadSubmissionResultData {
  received: boolean;
  duplicate: boolean;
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
