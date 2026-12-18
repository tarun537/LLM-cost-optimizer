import fs from 'node:fs';
import path from 'node:path';
import { NextFunction, Request, Response } from 'express';
import { env } from '../../config/env';
import { sendSuccess } from '../../utils/apiResponse';
import { extractOwnerToken } from './reports.auth';
import {
  buildCrawlerReportHtml,
  buildPublicReportMetaTags,
  renderPublicReportOgPng,
} from './reports.ogImage';
import {
  createPublicReportLink,
  getPublicReportByToken,
  listPublicReportsForAnalysis,
  revokePublicReportLink,
} from './reports.service';
import type { CreatePublicReportInput } from './reports.validation';

function applyPublicNoCacheHeaders(res: Response): void {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Referrer-Policy', 'no-referrer');
}

export async function createPublicReportController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawOwnerToken = extractOwnerToken(req);
    const body = req.body as CreatePublicReportInput;
    const created = await createPublicReportLink(body, rawOwnerToken);
    applyPublicNoCacheHeaders(res);
    sendSuccess(res, 201, {
      message: 'Shareable public report link created.',
      data: created,
    });
  } catch (error) {
    next(error);
  }
}

export async function listPublicReportsController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawOwnerToken = extractOwnerToken(req);
    const { analysisId } = req.params as { analysisId: string };
    const reports = await listPublicReportsForAnalysis(analysisId, rawOwnerToken);
    applyPublicNoCacheHeaders(res);
    sendSuccess(res, 200, {
      data: {
        count: reports.length,
        reports,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function revokePublicReportController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawOwnerToken = extractOwnerToken(req);
    const { reportId } = req.params as { reportId: string };
    const result = await revokePublicReportLink(reportId, rawOwnerToken);
    applyPublicNoCacheHeaders(res);
    sendSuccess(res, 200, {
      message: 'Shareable public report link has been revoked.',
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function getPublicReportController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    applyPublicNoCacheHeaders(res);
    const { token } = req.params as { token: string };
    const dto = await getPublicReportByToken(token);
    sendSuccess(res, 200, { data: dto });
  } catch (error) {
    next(error);
  }
}

export async function getPublicReportOgImageController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    applyPublicNoCacheHeaders(res);
    const { token } = req.params as { token: string };
    const dto = await getPublicReportByToken(token);
    const pngBuffer = renderPublicReportOgPng(dto);
    res.status(200);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Content-Length', String(pngBuffer.length));
    res.send(pngBuffer);
  } catch (error) {
    next(error);
  }
}

export async function getPublicReportCrawlerHtmlController(
  req: Request,
  res: Response,
): Promise<void> {
  applyPublicNoCacheHeaders(res);
  const { token } = req.params as { token: string };
  const backendBase = env.BACKEND_PUBLIC_URL.replace(/\/$/, '');
  const appBase = env.APP_URL.replace(/\/$/, '');
  const shareUrl = `${appBase}/report/${encodeURIComponent(token)}`;
  const ogImageUrl = `${backendBase}/api/reports/public/${encodeURIComponent(token)}/og-image.png`;

  let dto = null;
  let statusCode = 200;
  try {
    dto = await getPublicReportByToken(token);
  } catch {
    statusCode = 404;
  }

  const builtIndexPath = path.resolve(process.cwd(), '../frontend/dist/index.html');
  if (fs.existsSync(builtIndexPath)) {
    const rawHtml = fs.readFileSync(builtIndexPath, 'utf8');
    const metaTags = buildPublicReportMetaTags({ dto, shareUrl, ogImageUrl });
    const injectedHtml = rawHtml.replace('</head>', `    ${metaTags}\n  </head>`);
    res.status(statusCode).type('html').send(injectedHtml);
    return;
  }

  const html = buildCrawlerReportHtml({ dto, shareUrl, ogImageUrl });
  res.status(statusCode).type('html').send(html);
}
