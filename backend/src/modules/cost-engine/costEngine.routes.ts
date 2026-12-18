import { Router } from 'express';
import { requireJsonContentType } from '../../middleware/requireJsonContentType';
import { validateRequest } from '../../middleware/validateRequest';
import { analyzeCostController } from './costEngine.controller';
import { analyzeCostRequestSchema } from './costEngine.validation';

const costEngineRouter = Router();

costEngineRouter.post(
  '/analyze',
  requireJsonContentType,
  validateRequest({ body: analyzeCostRequestSchema }),
  analyzeCostController,
);

export default costEngineRouter;
