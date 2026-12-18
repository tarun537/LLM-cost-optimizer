import { NextFunction, Request, Response, Router } from 'express';
import aiIntakeRouter from '../modules/ai-intake/aiIntake.routes';
import costEngineRouter from '../modules/cost-engine/costEngine.routes';
import leadsRouter from '../modules/leads/leads.routes';
import pricingRouter from '../modules/pricing/pricing.routes';
import reportsRouter from '../modules/reports/reports.routes';
import { AppError } from '../utils/appError';
import healthRouter from './health.routes';

const apiRouter = Router();

apiRouter.use('/health', healthRouter);
apiRouter.use('/ai-intake', aiIntakeRouter);
apiRouter.use('/pricing', pricingRouter);
apiRouter.use('/cost-engine', costEngineRouter);
apiRouter.use('/leads', leadsRouter);
apiRouter.use('/reports', reportsRouter);

/**
 * Future module route structure (Phase 9+).
 * Explicitly returns 501 Not Implemented so unimplemented endpoints
 * never pretend to be functional prematurely.
 */
const futureModules = [{ path: '/workloads', label: 'Workload' }] as const;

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
