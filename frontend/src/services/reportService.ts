import axios from 'axios';
import { apiClient } from '@/services/apiClient';
import type { ApiErrorPayload } from '@/types/aiIntake';
import type {
  CreatedPublicReportResponse,
  PublicReportDto,
  ShareLinkSummaryItem,
} from '@/types/report';

export async function createShareReportLink(params: {
  analysisId: string;
  ownerToken: string;
  confirmPublicShare: true;
  expiresInDays?: number;
}): Promise<CreatedPublicReportResponse> {
  const response = await apiClient.post<{ success: true; data: CreatedPublicReportResponse }>(
    '/reports',
    {
      analysisId: params.analysisId,
      confirmPublicShare: params.confirmPublicShare,
      ...(params.expiresInDays !== undefined ? { expiresInDays: params.expiresInDays } : {}),
    },
    {
      headers: {
        Authorization: `Bearer ${params.ownerToken}`,
      },
    },
  );
  return response.data.data;
}

export async function listShareReportLinks(params: {
  analysisId: string;
  ownerToken: string;
}): Promise<ShareLinkSummaryItem[]> {
  const response = await apiClient.get<{
    success: true;
    data: { count: number; reports: ShareLinkSummaryItem[] };
  }>(`/reports/manage/${encodeURIComponent(params.analysisId)}`, {
    headers: {
      Authorization: `Bearer ${params.ownerToken}`,
    },
  });
  return response.data.data.reports;
}

export async function revokeShareReportLink(params: {
  reportId: string;
  ownerToken: string;
}): Promise<{ reportId: string; status: 'revoked'; revokedAt: string }> {
  const response = await apiClient.post<{
    success: true;
    data: { reportId: string; status: 'revoked'; revokedAt: string };
  }>(
    `/reports/${encodeURIComponent(params.reportId)}/revoke`,
    {},
    {
      headers: {
        Authorization: `Bearer ${params.ownerToken}`,
      },
    },
  );
  return response.data.data;
}

export async function fetchPublicReport(token: string): Promise<PublicReportDto> {
  const response = await apiClient.get<{ success: true; data: PublicReportDto }>(
    `/reports/public/${encodeURIComponent(token)}`,
  );
  return response.data.data;
}

export function formatReportError(error: unknown): string {
  if (axios.isAxiosError<ApiErrorPayload>(error)) {
    const payload = error.response?.data;
    const code = payload?.error?.code;

    if (error.response?.status === 404 || code === 'REPORT_UNAVAILABLE') {
      return (
        payload?.error?.message ??
        'This shared report is unavailable, expired, or has been revoked.'
      );
    }

    if (error.response?.status === 429 || code === 'PUBLIC_REPORT_RATE_LIMIT_EXCEEDED') {
      return 'Too many report requests right now. Please wait a moment and try again.';
    }

    if (error.response?.status === 401 || error.response?.status === 403) {
      return 'You are not authorized to manage sharing for this analysis. Run the analysis again to generate a fresh owner session.';
    }

    if (error.response) {
      return payload?.error?.message ?? 'Unable to process the report request right now.';
    }

    return 'Could not reach the server. Please check your connection and try again.';
  }

  return 'An unexpected error occurred while processing the shared report.';
}
