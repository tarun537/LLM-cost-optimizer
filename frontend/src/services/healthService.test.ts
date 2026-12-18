import { describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/services/apiClient';
import { fetchApiHealth } from '@/services/healthService';

describe('healthService', () => {
  it('requests /health via apiClient and returns response data', async () => {
    const mockPayload = {
      success: true,
      message: 'LLM Cost Optimizer API is running',
      timestamp: '2026-12-17T06:00:00.000Z',
    };

    const getSpy = vi.spyOn(apiClient, 'get').mockResolvedValueOnce({ data: mockPayload });

    const result = await fetchApiHealth();

    expect(getSpy).toHaveBeenCalledWith('/health');
    expect(result).toEqual(mockPayload);

    getSpy.mockRestore();
  });
});
