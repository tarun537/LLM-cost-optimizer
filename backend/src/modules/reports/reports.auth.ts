import type { PrismaClient } from '@prisma/client';
import type { Request } from 'express';
import { AppError } from '../../utils/appError';
import { isValidPublicTokenFormat, verifyTokenHash } from './reports.tokens';

export function extractOwnerToken(req: Request): string {
  const authHeader = req.header('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const bearerToken = authHeader.slice(7).trim();
    if (isValidPublicTokenFormat(bearerToken)) {
      return bearerToken;
    }
  }

  const headerToken = req.header('x-analysis-owner-token')?.trim();
  if (headerToken && isValidPublicTokenFormat(headerToken)) {
    return headerToken;
  }

  throw new AppError('Valid analysis owner authorization token is required.', 401, 'UNAUTHORIZED');
}

export async function assertAnalysisOwnership(params: {
  prisma: PrismaClient;
  analysisId: string;
  rawOwnerToken: string;
}): Promise<{ id: string; resultSnapshot: unknown }> {
  const analysis = await params.prisma.analysis.findUnique({
    where: { id: params.analysisId },
    select: {
      id: true,
      ownerTokenHash: true,
      resultSnapshot: true,
    },
  });

  if (
    !analysis ||
    !analysis.ownerTokenHash ||
    !verifyTokenHash(params.rawOwnerToken, analysis.ownerTokenHash)
  ) {
    throw new AppError(
      'You do not have permission to access or manage this analysis.',
      403,
      'FORBIDDEN',
    );
  }

  return {
    id: analysis.id,
    resultSnapshot: analysis.resultSnapshot,
  };
}
