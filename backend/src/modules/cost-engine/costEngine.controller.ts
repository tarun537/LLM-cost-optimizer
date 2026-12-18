import type { Prisma } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env';
import { getPrismaClient } from '../../config/prisma';
import { sendSuccess } from '../../utils/apiResponse';
import { generateOpaqueToken, hashToken } from '../reports/reports.tokens';
import { analyzeWorkloadsCost } from './costEngine.service';
import type { CostEngineWorkloadInput, OptimizationSettingsInput } from './costEngine.types';

export async function analyzeCostController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const body = req.body as {
      workloads: CostEngineWorkloadInput[];
      optimizationSettings: OptimizationSettingsInput;
    };

    const result = analyzeWorkloadsCost({
      workloads: body.workloads,
      optimizationSettings: body.optimizationSettings,
    });

    let sharingContext: { analysisId: string; ownerToken: string } | undefined;

    if (env.DATABASE_URL) {
      try {
        const prisma = getPrismaClient();
        const ownerToken = generateOpaqueToken(32);
        const ownerTokenHash = hashToken(ownerToken);

        const created = await prisma.analysis.create({
          data: {
            ownerTokenHash,
            inputSnapshot: {
              workloads: body.workloads,
              optimizationSettings: body.optimizationSettings,
            } as unknown as Prisma.InputJsonValue,
            resultSnapshot: result as unknown as Prisma.InputJsonValue,
            workloads: {
              create: body.workloads.map((w) => ({
                name: w.name,
                taskType: w.taskType,
                provider: w.provider,
                modelName: w.modelName,
                monthlyRequests: w.monthlyRequests,
                averageInputTokens: w.averageInputTokens,
                averageOutputTokens: w.averageOutputTokens,
                cacheableInputPercentage: w.cacheableInputPercentage,
                batchEligible: w.batchEligible,
                qualityRequirement: w.qualityRequirement,
                latencyRequirement: w.latencyRequirement,
                notes: w.notes ?? '',
              })),
            },
          },
          select: { id: true },
        });

        sharingContext = {
          analysisId: created.id,
          ownerToken,
        };
      } catch {
        // Keep cost analysis operational even if persistence is unavailable.
      }
    }

    sendSuccess(res, 200, {
      data: {
        ...result,
        ...(sharingContext ?? {}),
      },
    });
  } catch (error) {
    next(error);
  }
}
