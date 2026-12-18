import type { Prisma, PrismaClient } from '@prisma/client';
import { env } from '../../config/env';
import { getPrismaClient } from '../../config/prisma';
import { AppError } from '../../utils/appError';
import type { CostAnalysisSummary } from '../cost-engine/costEngine.types';
import { assertAnalysisOwnership } from './reports.auth';
import { mapAnalysisToPublicReportDto, publicReportDtoSchema } from './reports.sanitizer';
import { generateOpaqueToken, hashToken, isValidPublicTokenFormat } from './reports.tokens';
import type { PublicReportDto, ShareLinkSummaryItem } from './reports.types';
import type { CreatePublicReportInput } from './reports.validation';

export interface CreatedPublicReportResponse {
  reportId: string;
  shareToken: string;
  shareUrl: string;
  createdAt: string;
  expiresAt: string;
}

function isCostAnalysisSummary(value: unknown): value is CostAnalysisSummary {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const obj = value as { totals?: unknown; workloads?: unknown };
  return (
    typeof obj.totals === 'object' &&
    obj.totals !== null &&
    Array.isArray(obj.workloads) &&
    obj.workloads.length > 0
  );
}

export async function createPublicReportLink(
  input: CreatePublicReportInput,
  rawOwnerToken: string,
  deps?: {
    prisma?: PrismaClient;
    now?: () => Date;
    appUrl?: string;
  },
): Promise<CreatedPublicReportResponse> {
  const prisma = deps?.prisma ?? getPrismaClient();
  const now = (deps?.now ?? (() => new Date()))();
  const appUrl = (deps?.appUrl ?? env.APP_URL).replace(/\/$/, '');

  const analysis = await assertAnalysisOwnership({
    prisma,
    analysisId: input.analysisId,
    rawOwnerToken,
  });

  if (!isCostAnalysisSummary(analysis.resultSnapshot)) {
    throw new AppError(
      'This analysis is not eligible for public sharing because no completed result snapshot exists.',
      422,
      'ANALYSIS_NOT_SHAREABLE',
    );
  }

  const expiresInDays = input.expiresInDays ?? env.PUBLIC_REPORT_DEFAULT_EXPIRES_DAYS;
  const expiresAt = new Date(now.getTime() + expiresInDays * 24 * 60 * 60 * 1000);

  const sanitizedDto = mapAnalysisToPublicReportDto(analysis.resultSnapshot, now, expiresAt);
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);

  const created = await prisma.publicReport.create({
    data: {
      analysisId: analysis.id,
      tokenHash,
      sanitizedSnapshot: sanitizedDto as unknown as Prisma.InputJsonValue,
      createdAt: now,
      expiresAt,
    },
    select: {
      id: true,
      createdAt: true,
      expiresAt: true,
    },
  });

  return {
    reportId: created.id,
    shareToken: rawToken,
    shareUrl: `${appUrl}/report/${rawToken}`,
    createdAt: created.createdAt.toISOString(),
    expiresAt: created.expiresAt.toISOString(),
  };
}

export async function listPublicReportsForAnalysis(
  analysisId: string,
  rawOwnerToken: string,
  deps?: {
    prisma?: PrismaClient;
    now?: () => Date;
  },
): Promise<ShareLinkSummaryItem[]> {
  const prisma = deps?.prisma ?? getPrismaClient();
  const now = (deps?.now ?? (() => new Date()))();

  await assertAnalysisOwnership({
    prisma,
    analysisId,
    rawOwnerToken,
  });

  const rows = await prisma.publicReport.findMany({
    where: { analysisId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      createdAt: true,
      expiresAt: true,
      revokedAt: true,
    },
  });

  return rows.map((row) => {
    const status: ShareLinkSummaryItem['status'] = row.revokedAt
      ? 'revoked'
      : row.expiresAt <= now
        ? 'expired'
        : 'active';

    return {
      reportId: row.id,
      status,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
      revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    };
  });
}

export async function revokePublicReportLink(
  reportId: string,
  rawOwnerToken: string,
  deps?: {
    prisma?: PrismaClient;
    now?: () => Date;
  },
): Promise<{ reportId: string; status: 'revoked'; revokedAt: string }> {
  const prisma = deps?.prisma ?? getPrismaClient();
  const now = (deps?.now ?? (() => new Date()))();

  const existing = await prisma.publicReport.findUnique({
    where: { id: reportId },
    select: {
      id: true,
      analysisId: true,
      revokedAt: true,
    },
  });

  if (!existing) {
    throw new AppError(
      'You do not have permission to access or manage this report.',
      403,
      'FORBIDDEN',
    );
  }

  await assertAnalysisOwnership({
    prisma,
    analysisId: existing.analysisId,
    rawOwnerToken,
  });

  if (existing.revokedAt) {
    return {
      reportId: existing.id,
      status: 'revoked',
      revokedAt: existing.revokedAt.toISOString(),
    };
  }

  const updated = await prisma.publicReport.update({
    where: { id: existing.id },
    data: { revokedAt: now },
    select: { id: true, revokedAt: true },
  });

  return {
    reportId: updated.id,
    status: 'revoked',
    revokedAt: (updated.revokedAt ?? now).toISOString(),
  };
}

export async function getPublicReportByToken(
  rawToken: string,
  deps?: {
    prisma?: PrismaClient;
    now?: () => Date;
  },
): Promise<PublicReportDto> {
  const prisma = deps?.prisma ?? getPrismaClient();
  const now = (deps?.now ?? (() => new Date()))();

  if (!isValidPublicTokenFormat(rawToken)) {
    throw new AppError(
      'This shared report is unavailable, expired, or has been revoked.',
      404,
      'REPORT_UNAVAILABLE',
    );
  }

  const tokenHash = hashToken(rawToken);
  const report = await prisma.publicReport.findUnique({
    where: { tokenHash },
    select: {
      sanitizedSnapshot: true,
      expiresAt: true,
      revokedAt: true,
    },
  });

  if (!report || report.revokedAt !== null || report.expiresAt <= now) {
    throw new AppError(
      'This shared report is unavailable, expired, or has been revoked.',
      404,
      'REPORT_UNAVAILABLE',
    );
  }

  return publicReportDtoSchema.parse(report.sanitizedSnapshot);
}
