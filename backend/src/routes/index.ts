import { NextFunction, Request, Response, Router } from 'express';
import aiIntakeRouter from '../modules/ai-intake/aiIntake.routes';
import costEngineRouter from '../modules/cost-engine/costEngine.routes';
import pricingRouter from '../modules/pricing/pricing.routes';
import { AppError } from '../utils/appError';
import healthRouter from './health.routes';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/ai-intake', aiIntakeRouter);
apiRouter.use('/pricing', pricingRouter);
apiRouter.use('/cost-engine', costEngineRouter);

/**
 * Future module route structure (Phase 6+).
 * Explicitly returns 501 Not Implemented so unimplemented endpoints
 * never pretend to be functional prematurely.
 */
const futureModules = [
  { path: '/workloads', label: 'Workload' },
  { path: '/reports', label: 'Reports' },
  { path: '/leads', label: 'Leads' },
] as const;

for (const mod of futureModules) {
  apiRouter.all(mod.path, (_req: Request, _res: Response, next: NextFunction) => {
    next(
      new AppError(
        `${mod.label} module is planned for a future phase and is not implemented yet`,
        501,
        'NOT_IMPLEMENTED',
      ),
    );
  });
}

export default apiRouter;
