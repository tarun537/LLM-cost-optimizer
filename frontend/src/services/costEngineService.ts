import axios from 'axios';
import { apiClient } from '@/services/apiClient';
import type { ApiErrorPayload } from '@/types/aiIntake';
import type { AnalyzeCostSuccessResponse, CostAnalysisSummary } from '@/types/costEngine';
import type { Workload } from '@/types/workload';

export async function analyzeWorkloadsCost(workloads: Workload[]): Promise<CostAnalysisSummary> {
  const payload = {
    workloads: workloads.map((w) => ({
      id: w.id,
      name: w.name,
      taskType: w.taskType,
      provider: w.provider,
      modelName: w.modelName,
      monthlyRequests: w.monthlyRequests,
      averageInputTokens: w.averageInputTokens,
      averageOutputTokens: w.averageOutputTokens,
      cacheableInputPercentage: w.cacheableInputPercentage,
      batchEligible: w.batchEligible,
      qualityRequirement: w.qualityRequirement,
      latencyRequirement: w.latencyRequirement,
      notes: w.notes,
    })),
  };

  const response = await apiClient.post<AnalyzeCostSuccessResponse>(
    '/cost-engine/analyze',
    payload,
  );
  return response.data.data;
}

export function formatCostEngineError(error: unknown): string {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const payload = error.response?.data;
    const code = payload?.error?.code;

    if (code === 'UNSUPPORTED_MODEL_PRICING') {
      return (
        payload?.error?.message ??
        'One or more workloads reference a model without verified pricing. Edit the workload to use a supported model identifier.'
      );
    }

    if (code === 'VALIDATION_ERROR') {
      return 'One or more workloads failed validation. Please review your workload parameters.';
    }

    if (error.response) {
      return payload?.error?.message ?? 'Unable to complete cost analysis right now.';
    }

    return 'Could not reach the backend cost-engine API. Check that the server is running.';
  }

  return 'An unexpected error occurred while analyzing workload costs.';
}
