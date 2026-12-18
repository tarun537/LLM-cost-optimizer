import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/appError';

export function requireJsonContentType(req: Request, _res: Response, next: NextFunction): void {
  if (!req.is('application/json')) {
    next(
      new AppError('Content-Type header must be application/json', 415, 'UNSUPPORTED_MEDIA_TYPE'),
    );
    return;
  }

  next();
}
