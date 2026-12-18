import { Router } from 'express';
import { env } from '../../config/env';
import { createIpRateLimiter } from '../../middleware/rateLimit';
import { requireJsonContentType } from '../../middleware/requireJsonContentType';
import { validateRequest } from '../../middleware/validateRequest';
import { createLeadController } from './leads.controller';
import { createLeadSchema } from './leads.validation';

export const leadsRateLimiter = createIpRateLimiter({
  windowMs: env.LEADS_RATE_LIMIT_WINDOW_MS,
  maxRequests: env.LEADS_RATE_LIMIT_MAX_REQUESTS,
  code: 'LEADS_RATE_LIMIT_EXCEEDED',
  message: 'Too many lead submissions from this IP address. Please wait and try again.',
});

const leadsRouter = Router();

leadsRouter.post(
  '/',
  leadsRateLimiter,
  requireJsonContentType,
  validateRequest({ body: createLeadSchema }),
  createLeadController,
);

export default leadsRouter;
