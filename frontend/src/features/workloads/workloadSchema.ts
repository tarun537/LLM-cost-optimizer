import { z } from 'zod';
import {
  LATENCY_REQUIREMENTS,
  LLM_PROVIDERS,
  QUALITY_REQUIREMENTS,
  TASK_TYPES,
} from '@/types/workload';
import { NOTES_MAX_LENGTH } from '@/utils/workloadOptions';

function positiveIntField(label: string) {
  return z
    .number({
      required_error: `${label} is required`,
      invalid_type_error: `${label} must be a valid number`,
    })
    .finite(`${label} must be a finite number`)
    .min(0, `${label} cannot be negative`)
    .int(`${label} must be a whole number`)
    .gt(0, `${label} must be greater than zero`);
}

export const workloadDraftSchema = z.object({
  name: z
    .string({ required_error: 'Workload name is required' })
    .trim()
    .min(1, 'Workload name cannot be empty')
    .max(100, 'Workload name must be 100 characters or fewer'),
  taskType: z.enum(TASK_TYPES, {
    errorMap: () => ({ message: 'Please select a valid task type' }),
  }),
  provider: z.enum(LLM_PROVIDERS, {
    errorMap: () => ({ message: 'Please select a valid provider' }),
  }),
  modelName: z
    .string({ required_error: 'Model name is required' })
    .trim()
    .min(1, 'Model name cannot be empty')
    .max(120, 'Model name must be 120 characters or fewer'),
  monthlyRequests: positiveIntField('Monthly requests'),
  averageInputTokens: positiveIntField('Average input tokens'),
  averageOutputTokens: positiveIntField('Average output tokens'),
  cacheableInputPercentage: z
    .number({
      required_error: 'Cacheable input percentage is required',
      invalid_type_error: 'Cacheable input percentage must be a valid number',
    })
    .finite('Cacheable input percentage must be a finite number')
    .min(0, 'Cacheable percentage must be between 0 and 100')
    .max(100, 'Cacheable percentage must be between 0 and 100'),
  batchEligible: z.boolean(),
  qualityRequirement: z.enum(QUALITY_REQUIREMENTS, {
    errorMap: () => ({ message: 'Please select a valid quality requirement' }),
  }),
  latencyRequirement: z.enum(LATENCY_REQUIREMENTS, {
    errorMap: () => ({ message: 'Please select a valid latency requirement' }),
  }),
  notes: z.string().max(NOTES_MAX_LENGTH, `Notes must be ${NOTES_MAX_LENGTH} characters or fewer`),
});

export const workloadSchema = workloadDraftSchema.extend({
  id: z.string().trim().min(1, 'Workload ID is required'),
  notes: z
    .string()
    .max(NOTES_MAX_LENGTH, `Notes must be ${NOTES_MAX_LENGTH} characters or fewer`)
    .default(''),
});

export type WorkloadFormValues = z.infer<typeof workloadDraftSchema>;
