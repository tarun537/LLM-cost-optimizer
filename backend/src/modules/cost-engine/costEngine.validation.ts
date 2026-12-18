import { z } from 'zod';
import {
  LATENCY_REQUIREMENTS,
  LLM_PROVIDERS,
  NOTES_MAX_LENGTH,
  QUALITY_REQUIREMENTS,
  TASK_TYPES,
} from '../workload/workload.schema';

export const MAX_WORKLOADS_PER_ANALYSIS = 25;

export const costEngineWorkloadSchema = z
  .object({
    id: z.string().trim().min(1).max(120).optional(),
    name: z.string().trim().min(1, 'Workload name is required').max(100),
    taskType: z.enum(TASK_TYPES),
    provider: z.enum(LLM_PROVIDERS),
    modelName: z.string().trim().min(1, 'Model name is required').max(120),
    monthlyRequests: z
      .number()
      .finite()
      .int('Monthly requests must be a whole number')
      .min(0, 'Monthly requests cannot be negative')
      .max(1_000_000_000),
    averageInputTokens: z
      .number()
      .finite()
      .int('Average input tokens must be a whole number')
      .min(0, 'Average input tokens cannot be negative')
      .max(2_000_000),
    averageOutputTokens: z
      .number()
      .finite()
      .int('Average output tokens must be a whole number')
      .min(0, 'Average output tokens cannot be negative')
      .max(500_000),
    cacheableInputPercentage: z.number().finite().int().min(0).max(100).default(0),
    batchEligible: z.boolean().default(false),
    qualityRequirement: z.enum(QUALITY_REQUIREMENTS),
    latencyRequirement: z.enum(LATENCY_REQUIREMENTS),
    notes: z.string().max(NOTES_MAX_LENGTH).optional().default(''),
  })
  .strict();

export const optimizationSettingsSchema = z
  .object({
    enableModelDowngrade: z.boolean().default(true),
    enablePromptCaching: z.boolean().default(true),
    enableBatchProcessing: z.boolean().default(true),
    enableModelRouting: z.boolean().default(true),
    enableCommittedCapacity: z.boolean().default(true),
    pricingWindow: z.enum(['peak', 'off_peak']).default('peak'),
    routingRule: z
      .object({
        enabled: z.boolean(),
        lightweightTrafficPercentage: z.number().finite().int().min(0).max(100),
        targetModel: z
          .object({
            provider: z.enum(LLM_PROVIDERS),
            modelId: z.string().trim().min(1).max(120),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .default({
    enableModelDowngrade: true,
    enablePromptCaching: true,
    enableBatchProcessing: true,
    enableModelRouting: true,
    enableCommittedCapacity: true,
    pricingWindow: 'peak',
  });

export const analyzeCostRequestSchema = z
  .object({
    workloads: z
      .array(costEngineWorkloadSchema)
      .min(1, 'At least one workload is required for cost analysis')
      .max(
        MAX_WORKLOADS_PER_ANALYSIS,
        `At most ${MAX_WORKLOADS_PER_ANALYSIS} workloads can be analyzed in a single request`,
      ),
    optimizationSettings: optimizationSettingsSchema,
  })
  .strict();
