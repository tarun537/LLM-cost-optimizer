import axios from 'axios';
import { apiClient } from '@/services/apiClient';
import type { ApiErrorPayload } from '@/types/aiIntake';
import type { LeadSubmissionPayload, LeadSubmissionSuccessResponse } from '@/types/lead';

export async function submitLeadInquiry(
  payload: LeadSubmissionPayload,
): Promise<{ message: string; data: LeadSubmissionSuccessResponse['data'] }> {
  const response = await apiClient.post<LeadSubmissionSuccessResponse>('/leads', payload);
  return {
    message: response.data.message,
    data: response.data.data,
  };
}

export function formatLeadError(error: unknown): string {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const payload = error.response?.data;
    const code = payload?.error?.code;

    if (error.response?.status === 429 || code === 'LEADS_RATE_LIMIT_EXCEEDED') {
      return (
        payload?.error?.message ??
        'Too many inquiry submissions from your connection. Please wait and try again.'
      );
    }

    if (code === 'VALIDATION_ERROR') {
      return 'Please check the highlighted form fields and try again.';
    }

    if (error.response) {
      return payload?.error?.message ?? 'Unable to submit your inquiry right now.';
    }

    return 'Could not reach the server to submit your inquiry. Please check your connection.';
  }

  return 'An unexpected error occurred while submitting your inquiry.';
}
