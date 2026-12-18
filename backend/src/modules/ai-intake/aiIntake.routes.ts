import { Router } from 'express';
import { env } from '../../config/env';
import { createIpRateLimiter } from '../../middleware/rateLimit';
import { requireJsonContentType } from '../../middleware/requireJsonContentType';
import { validateRequest } from '../../middleware/validateRequest';
import { createExtractWorkloadController } from './aiIntake.controller';
import { createExtractWorkloadRequestSchema } from './aiIntake.schema';
import type { ExtractWorkloadDeps } from './aiIntake.service';

export interface CreateAiIntakeRouterOptions {
  deps?: ExtractWorkloadDeps;
  maxInputLength?: number;
  rateLimitWindowMs?: number;
  rateLimitMaxRequests?: number;
}

export function createAiIntakeRouter(options: CreateAiIntakeRouterOptions = {}) {
  const router = Router();
  const maxInputLength = options.maxInputLength ?? env.AI_MAX_INPUT_LENGTH;
  const rateLimiter = createIpRateLimiter({
    windowMs: options.rateLimitWindowMs ?? env.AI_RATE_LIMIT_WINDOW_MS,
    maxRequests: options.rateLimitMaxRequests ?? env.AI_RATE_LIMIT_MAX_REQUESTS,
    code: 'AI_RATE_LIMIT_EXCEEDED',
    message: 'Too many AI extraction requests from this IP. Please wait before trying again.',
  });

  const requestSchema = createExtractWorkloadRequestSchema(maxInputLength);
  const controller = createExtractWorkloadController(options.deps);

  router.post(
    '/extract',
    rateLimiter,
    requireJsonContentType,
    validateRequest({ body: requestSchema }),
    controller,
  );

  return { router, rateLimiter };
}

const { router: aiIntakeRouter } = createAiIntakeRouter();
export default aiIntakeRouter;
