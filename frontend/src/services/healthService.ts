import { apiClient } from '@/services/apiClient';
import type { HealthResponse } from '@/types/api';

export async function fetchApiHealth(): Promise<HealthResponse> {
  const response = await apiClient.get<HealthResponse>('/health');
  return response.data;
}
