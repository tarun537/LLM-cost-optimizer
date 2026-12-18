import type { WorkloadDraft } from '@/types/workload';

export type WorkloadFieldKey = keyof WorkloadDraft;

export interface ExtractedWorkloadData {
  workload: WorkloadDraft;
  confidence: number;
  missingFields: WorkloadFieldKey[];
  uncertainFields: WorkloadFieldKey[];
  clarificationQuestions: string[];
}

export interface ExtractWorkloadSuccessResponse {
  success: true;
  data: ExtractedWorkloadData;
  timestamp: string;
}

export interface ApiErrorPayload {
  success: false;
  error: {
    code: string;
    message: string;
    details?: {
      fieldErrors?: Record<string, string[] | undefined>;
      formErrors?: string[];
    };
  };
  timestamp?: string;
}
