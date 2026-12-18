import { describe, expect, it } from 'vitest';
import { workloadDraftSchema } from '@/features/workloads/workloadSchema';
import { DEFAULT_WORKLOAD_DRAFT } from '@/utils/workloadOptions';

describe('workloadDraftSchema validation', () => {
  const validDraft = {
    ...DEFAULT_WORKLOAD_DRAFT,
    name: 'Support Ticket Classifier',
    modelName: 'gpt-4o-mini',
  };

  it('accepts a valid workload draft', () => {
    const result = workloadDraftSchema.safeParse(validDraft);
    expect(result.success).toBe(true);
  });

  it('rejects empty required fields (name and modelName)', () => {
    const result = workloadDraftSchema.safeParse({
      ...validDraft,
      name: '   ',
      modelName: '',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const fieldErrors = result.error.flatten().fieldErrors;
      expect(fieldErrors.name?.[0]).toMatch(/cannot be empty/i);
      expect(fieldErrors.modelName?.[0]).toMatch(/cannot be empty/i);
    }
  });

  it('rejects invalid monthly requests and token counts (negative, zero, or non-integer)', () => {
    const negativeResult = workloadDraftSchema.safeParse({
      ...validDraft,
      monthlyRequests: 0,
      averageInputTokens: -10,
      averageOutputTokens: 12.5,
    });

    expect(negativeResult.success).toBe(false);
    if (!negativeResult.success) {
      const fieldErrors = negativeResult.error.flatten().fieldErrors;
      expect(fieldErrors.monthlyRequests?.[0]).toMatch(/greater than zero/i);
      expect(fieldErrors.averageInputTokens?.[0]).toMatch(/cannot be negative/i);
      expect(fieldErrors.averageOutputTokens?.[0]).toMatch(/whole number/i);
    }
  });

  it('rejects cacheable input percentage outside 0 to 100', () => {
    const belowZero = workloadDraftSchema.safeParse({
      ...validDraft,
      cacheableInputPercentage: -1,
    });
    const aboveHundred = workloadDraftSchema.safeParse({
      ...validDraft,
      cacheableInputPercentage: 101,
    });

    expect(belowZero.success).toBe(false);
    expect(aboveHundred.success).toBe(false);
    if (!aboveHundred.success) {
      expect(aboveHundred.error.flatten().fieldErrors.cacheableInputPercentage?.[0]).toMatch(
        /between 0 and 100/i,
      );
    }
  });
});
