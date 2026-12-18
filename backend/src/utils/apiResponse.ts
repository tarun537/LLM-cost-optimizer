import { Response } from 'express';

export interface ApiSuccessBody<T = unknown> {
  success: true;
  message?: string;
  data?: T;
  timestamp: string;
}

export function sendSuccess<T>(
  res: Response,
  statusCode: number,
  options: { message?: string; data?: T } = {},
): void {
  const body: ApiSuccessBody<T> = {
    success: true,
    ...(options.message !== undefined ? { message: options.message } : {}),
    ...(options.data !== undefined ? { data: options.data } : {}),
    timestamp: new Date().toISOString(),
  };

  res.status(statusCode).json(body);
}
