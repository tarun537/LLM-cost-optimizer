import { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { analyzeWorkloadsCost } from './costEngine.service';
import type { CostEngineWorkloadInput, OptimizationSettingsInput } from './costEngine.types';

export function analyzeCostController(req: Request, res: Response, next: NextFunction): void {
  try {
    const body = req.body as {
      workloads: CostEngineWorkloadInput[];
      optimizationSettings: OptimizationSettingsInput;
    };

    const result = analyzeWorkloadsCost({
      workloads: body.workloads,
      optimizationSettings: body.optimizationSettings,
    });

    sendSuccess(res, 200, { data: result });
  } catch (error) {
    next(error);
  }
}
