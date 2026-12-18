import { Router } from 'express';
import { validateRequest } from '../../middleware/validateRequest';
import { sendSuccess } from '../../utils/apiResponse';
import { listPricingModels } from './pricing.service';
import { pricingLookupQuerySchema } from './pricing.validation';

const pricingRouter = Router();

pricingRouter.get('/', validateRequest({ query: pricingLookupQuerySchema }), (req, res) => {
  const query = req.query as unknown as {
    provider?: Parameters<typeof listPricingModels>[0] extends infer O
      ? O extends { provider?: infer P }
        ? P
        : never
      : never;
    includeDeprecated?: boolean;
  };
  const models = listPricingModels({
    provider: query.provider,
    includeDeprecated: query.includeDeprecated,
  });

  sendSuccess(res, 200, {
    data: {
      count: models.length,
      models,
    },
  });
});

export default pricingRouter;
