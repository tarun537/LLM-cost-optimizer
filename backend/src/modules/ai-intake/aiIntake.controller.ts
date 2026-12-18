import { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { extractWorkloadFromDescription, type ExtractWorkloadDeps } from './aiIntake.service';

export function createExtractWorkloadController(deps?: ExtractWorkloadDeps) {
  return async function extractWorkloadController(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const { description } = req.body as { description: string };
      const result = await extractWorkloadFromDescription(description, deps);
      sendSuccess(res, 200, { data: result });
    } catch (error) {
      next(error);
    }
  };
}
