import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { AppError } from '../utils/appError';

interface ErrorResponseBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  timestamp: string;
}

interface ExpressBodyParserError extends Error {
  status?: number;
  type?: string;
}

function isBodyParserSyntaxError(err: unknown): err is ExpressBodyParserError {
  return (
    err instanceof SyntaxError &&
    typeof (err as ExpressBodyParserError).status === 'number' &&
    (err as ExpressBodyParserError).status === 400
  );
}

function isPayloadTooLargeError(err: unknown): err is ExpressBodyParserError {
  return (
    err instanceof Error &&
    ((err as ExpressBodyParserError).type === 'entity.too.large' ||
      (err as ExpressBodyParserError).status === 413)
  );
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response<ErrorResponseBody>,
  _next: NextFunction,
): void {
  const timestamp = new Date().toISOString();

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
      timestamp,
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.flatten(),
      },
      timestamp,
    });
    return;
  }

  if (isBodyParserSyntaxError(err)) {
    res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
      timestamp,
    });
    return;
  }

  if (isPayloadTooLargeError(err)) {
    res.status(413).json({
      success: false,
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the allowed size limit',
      },
      timestamp,
    });
    return;
  }

  const message =
    env.NODE_ENV === 'production'
      ? 'An unexpected internal error occurred'
      : err instanceof Error
        ? err.message
        : 'Unknown error';

  const requestId = typeof res.locals?.requestId === 'string' ? res.locals.requestId : 'unknown';

  if (env.NODE_ENV !== 'test') {
    console.error(
      `[Unhandled Error] requestId=${requestId}`,
      err instanceof Error ? err.message : 'Unknown error',
    );
  }

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message,
    },
    timestamp,
  });
}
