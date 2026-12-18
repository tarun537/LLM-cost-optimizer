import { describe, expect, it } from 'vitest';
import {
  WORKLOAD_STORAGE_KEY,
  clearStoredWorkloads,
  loadStoredWorkloads,
  saveStoredWorkloads,
} from '@/services/workloadStorage';
import type { Workload } from '@/types/workload';

const sampleWorkload: Workload = {
  id: 'wl-1',
  name: 'Customer Chat',
  taskType: 'customer_support',
  provider: 'anthropic',
  modelName: 'claude-3-7-sonnet',
  monthlyRequests: 25000,
  averageInputTokens: 1200,
  averageOutputTokens: 350,
  cacheableInputPercentage: 40,
  batchEligible: false,
  qualityRequirement: 'high',
  latencyRequirement: 'under_2s',
  notes: 'Primary support bot',
};

describe('workloadStorage', () => {
  it('persists and restores multiple workloads via versioned localStorage key', () => {
    const secondWorkload: Workload = {
      ...sampleWorkload,
      id: 'wl-2',
      name: 'Nightly Summarizer',
      taskType: 'summarization',
      batchEligible: true,
    };

    const saved = saveStoredWorkloads([sampleWorkload, secondWorkload]);
    expect(saved).toBe(true);
    expect(window.localStorage.getItem(WORKLOAD_STORAGE_KEY)).toBeTruthy();

    const loaded = loadStoredWorkloads();
    expect(loaded.recoveredFromCorruption).toBe(false);
    expect(loaded.workloads).toEqual([sampleWorkload, secondWorkload]);
  });

  it('safely handles malformed localStorage JSON without throwing', () => {
    window.localStorage.setItem(WORKLOAD_STORAGE_KEY, '{not-valid-json');

    const loaded = loadStoredWorkloads();
    expect(loaded.workloads).toEqual([]);
    expect(loaded.recoveredFromCorruption).toBe(true);
  });

  it('filters out invalid workload entries while preserving valid ones', () => {
    window.localStorage.setItem(
      WORKLOAD_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        workloads: [sampleWorkload, { id: 'bad', name: '' }],
      }),
    );

    const loaded = loadStoredWorkloads();
    expect(loaded.workloads).toEqual([sampleWorkload]);
    expect(loaded.recoveredFromCorruption).toBe(true);
  });

  it('clears stored workloads', () => {
    saveStoredWorkloads([sampleWorkload]);
    clearStoredWorkloads();

    const loaded = loadStoredWorkloads();
    expect(loaded.workloads).toEqual([]);
  });
});
