import { z } from 'zod';
import { LLM_PROVIDERS } from '../workload/workload.schema';

export const pricingLookupQuerySchema = z.object({
  provider: z.enum(LLM_PROVIDERS).optional(),
  includeDeprecated: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export const modelLookupParamsSchema = z.object({
  provider: z.enum(LLM_PROVIDERS),
  modelId: z.string().trim().min(1).max(120),
});
