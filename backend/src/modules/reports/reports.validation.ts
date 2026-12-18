import { z } from 'zod';
import { env } from '../../config/env';

export const createPublicReportSchema = z
  .object({
    analysisId: z.string().trim().uuid('Valid analysisId is required'),
    confirmPublicShare: z.literal(true, {
      errorMap: () => ({
        message: 'Explicit confirmation is required before creating a public share link.',
      }),
    }),
    expiresInDays: z.number().int().min(1).max(env.PUBLIC_REPORT_MAX_EXPIRES_DAYS).optional(),
  })
  .strict();

export const manageAnalysisParamsSchema = z.object({
  analysisId: z.string().trim().uuid('Invalid analysisId parameter'),
});

export const revokeReportParamsSchema = z.object({
  reportId: z.string().trim().uuid('Invalid reportId parameter'),
});

export type CreatePublicReportInput = z.infer<typeof createPublicReportSchema>;
