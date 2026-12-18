import { z } from 'zod';
import { workloadSchema } from '@/features/workloads/workloadSchema';
import type { Workload } from '@/types/workload';

export const WORKLOAD_STORAGE_KEY = 'llm-cost-optimizer:workloads:v1';
export const WORKLOAD_STORAGE_VERSION = 1;

const storedPayloadSchema = z.object({
  version: z.literal(WORKLOAD_STORAGE_VERSION),
  updatedAt: z.string().optional(),
  workloads: z.array(z.unknown()),
});

export interface LoadWorkloadsResult {
  workloads: Workload[];
  recoveredFromCorruption: boolean;
}

export function loadStoredWorkloads(): LoadWorkloadsResult {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return { workloads: [], recoveredFromCorruption: false };
  }

  try {
    const raw = window.localStorage.getItem(WORKLOAD_STORAGE_KEY);
    if (!raw) {
      return { workloads: [], recoveredFromCorruption: false };
    }

    const parsedJson: unknown = JSON.parse(raw);
    const envelopeResult = storedPayloadSchema.safeParse(parsedJson);

    if (!envelopeResult.success) {
      return { workloads: [], recoveredFromCorruption: true };
    }

    const validWorkloads: Workload[] = [];
    let skippedInvalid = false;

    for (const candidate of envelopeResult.data.workloads) {
      const itemResult = workloadSchema.safeParse(candidate);
      if (itemResult.success) {
        validWorkloads.push(itemResult.data);
      } else {
        skippedInvalid = true;
      }
    }

    return {
      workloads: validWorkloads,
      recoveredFromCorruption: skippedInvalid,
    };
  } catch {
    return { workloads: [], recoveredFromCorruption: true };
  }
}

export function saveStoredWorkloads(workloads: Workload[]): boolean {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return false;
  }

  try {
    const payload = {
      version: WORKLOAD_STORAGE_VERSION,
      updatedAt: new Date().toISOString(),
      workloads,
    };
    window.localStorage.setItem(WORKLOAD_STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function clearStoredWorkloads(): void {
  if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
    return;
  }

  try {
    window.localStorage.removeItem(WORKLOAD_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors in restricted environments.
  }
}
