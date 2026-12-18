import { Router } from 'express';
import { env } from '../../config/env';
import { createIpRateLimiter } from '../../middleware/rateLimit';
import { requireJsonContentType } from '../../middleware/requireJsonContentType';
import { validateRequest } from '../../middleware/validateRequest';
import { analyzeCostController } from './costEngine.controller';
import { analyzeCostRequestSchema } from './costEngine.validation';

export const costEngineRateLimiter = createIpRateLimiter({
  windowMs: env.COST_ENGINE_RATE_LIMIT_WINDOW_MS,
  maxRequests: env.COST_ENGINE_RATE_LIMIT_MAX_REQUESTS,
  code: 'COST_ENGINE_RATE_LIMIT_EXCEEDED',
  message: 'Too many cost analysis requests. Please wait and try again.',
});

const costEngineRouter = Router();

costEngineRouter.post(
  '/analyze',
  costEngineRateLimiter,
  requireJsonContentType,
  validateRequest({ body: analyzeCostRequestSchema }),
  analyzeCostController,
);

export default costEngineRouter;
