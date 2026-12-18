import { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import { submitLead } from './leads.service';
import type { CreateLeadInput } from './leads.validation';

export async function createLeadController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const payload = req.body as CreateLeadInput;
    const result = await submitLead(payload);
    const statusCode = result.duplicate ? 200 : 201;

    sendSuccess(res, statusCode, {
      message: result.message,
      data: {
        received: result.received,
        duplicate: result.duplicate,
        retryAttempted: result.retryAttempted,
        retryUnavailableReason: result.retryUnavailableReason,
        emailStatus: result.emailStatus,
        ...(result.consentTimestamp ? { consentTimestamp: result.consentTimestamp } : {}),
        emailNote: result.emailNote,
      },
    });
  } catch (error) {
    next(error);
  }
}
