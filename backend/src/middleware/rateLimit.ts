import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/appError';

export interface IpRateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  code?: string;
  message?: string;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

/**
 * In-memory per-IP fixed-window rate limiter.
 * Enforces limits per backend server process; multi-instance deployments require
 * a shared store (e.g., Redis or PostgreSQL).
 */
export function createIpRateLimiter(options: IpRateLimiterOptions) {
  const buckets = new Map<string, RateLimitBucket>();

  function middleware(req: Request, res: Response, next: NextFunction): void {
    const now = Date.now();
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';

    // Opportunistically prune expired buckets to bound memory growth.
    if (buckets.size > 1000) {
      for (const [key, bucket] of buckets.entries()) {
        if (bucket.resetAt <= now) {
          buckets.delete(key);
        }
      }
    }

    const existing = buckets.get(clientIp);
    const activeBucket: RateLimitBucket =
      !existing || existing.resetAt <= now
        ? { count: 0, resetAt: now + options.windowMs }
        : existing;

    activeBucket.count += 1;
    buckets.set(clientIp, activeBucket);

    const remaining = Math.max(0, options.maxRequests - activeBucket.count);
    const retryAfterSeconds = Math.max(1, Math.ceil((activeBucket.resetAt - now) / 1000));

    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(activeBucket.resetAt / 1000)));

    if (activeBucket.count > options.maxRequests) {
      res.setHeader('Retry-After', String(retryAfterSeconds));
      next(
        new AppError(
          options.message ?? 'Too many AI extraction requests. Please wait and try again.',
          429,
          options.code ?? 'RATE_LIMIT_EXCEEDED',
        ),
      );
      return;
    }

    next();
  }

  middleware.reset = () => {
    buckets.clear();
  };

  return middleware;
}
