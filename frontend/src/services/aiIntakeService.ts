import axios from 'axios';
import { apiClient } from '@/services/apiClient';
import type {
  ApiErrorPayload,
  ExtractedWorkloadData,
  ExtractWorkloadSuccessResponse,
} from '@/types/aiIntake';

export const AI_INTAKE_MIN_LENGTH = 10;
export const AI_INTAKE_MAX_LENGTH = 2000;

export async function extractWorkloadWithAi(description: string): Promise<ExtractedWorkloadData> {
  const response = await apiClient.post<ExtractWorkloadSuccessResponse>(
    '/ai-intake/extract',
    { description },
    { timeout: 20000 },
  );

  return response.data.data;
}

export function formatAiIntakeError(error: unknown): string {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    if (error.code === 'ECONNABORTED') {
      return 'The AI extraction request timed out. Please try again or enter the workload manually.';
    }

    const payload = error.response?.data;
    const code = payload?.error?.code;

    switch (code) {
      case 'AI_NOT_CONFIGURED':
        return 'AI extraction is not configured on the server (missing LLM API key). You can continue using manual workload entry below.';
      case 'AI_DAILY_BUDGET_EXCEEDED':
        return 'The daily AI extraction budget ($5.00/day UTC) has been reached. Please enter your workload manually or try again tomorrow.';
      case 'AI_RATE_LIMIT_EXCEEDED':
      case 'AI_PROVIDER_RATE_LIMITED':
        return 'Too many AI extraction requests right now. Please wait a moment and try again, or enter the workload manually.';
      case 'AI_PROVIDER_AUTH_FAILED':
        return 'AI provider authentication failed on the server. Please enter your workload manually.';
      case 'AI_PROVIDER_TIMEOUT':
        return 'The AI provider took too long to respond. Please try again or enter the workload manually.';
      case 'AI_PROVIDER_UNAVAILABLE':
      case 'AI_PROVIDER_UNSUPPORTED':
      case 'AI_PROVIDER_REJECTED':
      case 'AI_BUDGET_UNAVAILABLE':
      case 'AI_MODEL_PRICING_UNKNOWN':
        return 'The AI extraction service is temporarily unavailable or misconfigured. Please use manual workload entry.';
      case 'AI_INVALID_OUTPUT':
        return 'The AI response could not be validated safely. Please try rephrasing or enter the workload manually.';
      case 'VALIDATION_ERROR': {
        const descError = payload?.error?.details?.fieldErrors?.description?.[0];
        return descError ?? 'Please provide a valid workload description.';
      }
      default:
        if (error.response) {
          return (
            payload?.error?.message ??
            'Unable to extract workload right now. Please enter the workload manually.'
          );
        }
        return 'Could not reach the backend API. Check that the server is running or enter your workload manually.';
    }
  }

  return 'An unexpected error occurred while extracting your workload.';
}
