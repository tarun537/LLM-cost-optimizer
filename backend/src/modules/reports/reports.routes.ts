import { Router } from 'express';
import { env } from '../../config/env';
import { createIpRateLimiter } from '../../middleware/rateLimit';
import { requireJsonContentType } from '../../middleware/requireJsonContentType';
import { validateRequest } from '../../middleware/validateRequest';
import {
  createPublicReportController,
  getPublicReportController,
  getPublicReportOgImageController,
  listPublicReportsController,
  revokePublicReportController,
} from './reports.controller';
import {
  createPublicReportSchema,
  manageAnalysisParamsSchema,
  revokeReportParamsSchema,
} from './reports.validation';

export const publicReportRateLimiter = createIpRateLimiter({
  windowMs: env.PUBLIC_REPORT_RATE_LIMIT_WINDOW_MS,
  maxRequests: env.PUBLIC_REPORT_RATE_LIMIT_MAX_REQUESTS,
  code: 'PUBLIC_REPORT_RATE_LIMIT_EXCEEDED',
  message: 'Too many public report requests. Please wait and try again.',
});

const reportsRouter = Router();

reportsRouter.post(
  '/',
  publicReportRateLimiter,
  requireJsonContentType,
  validateRequest({ body: createPublicReportSchema }),
  createPublicReportController,
);

reportsRouter.get(
  '/manage/:analysisId',
  publicReportRateLimiter,
  validateRequest({ params: manageAnalysisParamsSchema }),
  listPublicReportsController,
);

reportsRouter.post(
  '/:reportId/revoke',
  publicReportRateLimiter,
  validateRequest({ params: revokeReportParamsSchema }),
  revokePublicReportController,
);

reportsRouter.get(
  '/public/:token/og-image.png',
  publicReportRateLimiter,
  getPublicReportOgImageController,
);
reportsRouter.get('/public/:token', publicReportRateLimiter, getPublicReportController);

export default reportsRouter;
