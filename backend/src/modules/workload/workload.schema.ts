import { z } from 'zod';

export const TASK_TYPES = [
  'classification',
  'customer_support',
  'code_generation',
  'content_generation',
  'data_extraction',
  'summarization',
  'reasoning',
  'translation',
  'other',
] as const;

export type TaskType = (typeof TASK_TYPES)[number];

export const LLM_PROVIDERS = [
  'openai',
  'anthropic',
  'google',
  'mistral',
  'deepseek',
  'other_self_hosted',
] as const;

export type LlmProvider = (typeof LLM_PROVIDERS)[number];

export const QUALITY_REQUIREMENTS = ['basic', 'medium', 'high', 'critical'] as const;

export type QualityRequirement = (typeof QUALITY_REQUIREMENTS)[number];

export const LATENCY_REQUIREMENTS = ['flexible', 'under_5s', 'under_2s', 'under_500ms'] as const;

export type LatencyRequirement = (typeof LATENCY_REQUIREMENTS)[number];

export const NOTES_MAX_LENGTH = 500;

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

export const workloadDraftSchema = z
  .object({
    name: z
      .string({ required_error: 'Workload name is required' })
      .trim()
      .min(1, 'Workload name cannot be empty')
      .max(100, 'Workload name must be 100 characters or fewer'),
    taskType: z.enum(TASK_TYPES),
    provider: z.enum(LLM_PROVIDERS),
    modelName: z
      .string({ required_error: 'Model name is required' })
      .trim()
      .min(1, 'Model name cannot be empty')
      .max(120, 'Model name must be 120 characters or fewer'),
    monthlyRequests: positiveIntField('Monthly requests'),
    averageInputTokens: positiveIntField('Average input tokens'),
    averageOutputTokens: positiveIntField('Average output tokens'),
    cacheableInputPercentage: z
      .number()
      .finite('Cacheable input percentage must be a finite number')
      .int('Cacheable input percentage must be a whole number')
      .min(0, 'Cacheable percentage must be between 0 and 100')
      .max(100, 'Cacheable percentage must be between 0 and 100'),
    batchEligible: z.boolean(),
    qualityRequirement: z.enum(QUALITY_REQUIREMENTS),
    latencyRequirement: z.enum(LATENCY_REQUIREMENTS),
    notes: z
      .string()
      .max(NOTES_MAX_LENGTH, `Notes must be ${NOTES_MAX_LENGTH} characters or fewer`),
  })
  .strict();

export type WorkloadDraft = z.infer<typeof workloadDraftSchema>;
