import express from 'express';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { env, parseEnv } from '../src/config/env';
import { errorHandler } from '../src/middleware/errorHandler';
import { requestIdMiddleware } from '../src/middleware/requestId';
import { costEngineRateLimiter } from '../src/modules/cost-engine/costEngine.routes';

describe('Phase 9: Production Security, Hardening & Observability', () => {
  const app = createApp();

  afterEach(() => {
    costEngineRateLimiter.reset();
    vi.restoreAllMocks();
  });

  describe('Environment security validation', () => {
    it('rejects wildcard CLIENT_ORIGIN="*" and requires DATABASE_URL in production', () => {
      expect(() =>
        parseEnv({
          NODE_ENV: 'development',
          CLIENT_ORIGIN: '*',
        }),
      ).toThrow(/Invalid backend environment variables/);

      expect(() =>
        parseEnv({
          NODE_ENV: 'production',
          CLIENT_ORIGIN: 'https://meterline.example',
          APP_URL: 'https://meterline.example',
          BACKEND_PUBLIC_URL: 'https://api.meterline.example',
        }),
      ).toThrow(/DATABASE_URL/);
    });

    it('requires EMAIL_API_KEY and EMAIL_FROM_ADDRESS when EMAIL_PROVIDER=resend in production', () => {
      expect(() =>
        parseEnv({
          NODE_ENV: 'production',
          DATABASE_URL: 'postgresql://user:pass@db.example:5432/app',
          CLIENT_ORIGIN: 'https://meterline.example',
          APP_URL: 'https://meterline.example',
          BACKEND_PUBLIC_URL: 'https://api.meterline.example',
          EMAIL_PROVIDER: 'resend',
        }),
      ).toThrow(/EMAIL_API_KEY/);
    });

    it('rejects PUBLIC_REPORT_DEFAULT_EXPIRES_DAYS greater than PUBLIC_REPORT_MAX_EXPIRES_DAYS', () => {
      expect(() =>
        parseEnv({
          NODE_ENV: 'test',
          PUBLIC_REPORT_DEFAULT_EXPIRES_DAYS: '60',
          PUBLIC_REPORT_MAX_EXPIRES_DAYS: '30',
        }),
      ).toThrow(/PUBLIC_REPORT_DEFAULT_EXPIRES_DAYS/);
    });
  });

  describe('Correlation IDs and error sanitization', () => {
    it('generates X-Request-Id when missing or unsafe, and preserves valid alphanumeric IDs', async () => {
      const generatedRes = await request(app).get('/api/health');
      expect(generatedRes.status).toBe(200);
      expect(generatedRes.headers['x-request-id']).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
      );

      const validRes = await request(app)
        .get('/api/health')
        .set('X-Request-Id', 'req_trace_12345678');
      expect(validRes.headers['x-request-id']).toBe('req_trace_12345678');

      const unsafeRes = await request(app).get('/api/health').set('X-Request-Id', 'bad<script>');
      expect(unsafeRes.headers['x-request-id']).not.toBe('bad<script>');
      expect(unsafeRes.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/i);
    });

    it('suppresses internal error messages and stack traces in production mode', async () => {
      const originalNodeEnv = env.NODE_ENV;
      env.NODE_ENV = 'production';
      try {
        const testApp = express();
        testApp.use(requestIdMiddleware);
        testApp.get('/boom', () => {
          throw new Error('postgresql://secret-user:secret-pass@internal-host:5432/db');
        });
        testApp.use(errorHandler);

        const res = await request(testApp).get('/boom');
        expect(res.status).toBe(500);
        expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
        expect(res.body.error.message).toBe('An unexpected internal error occurred');
        const serialized = JSON.stringify(res.body);
        expect(serialized).not.toContain('secret-pass');
        expect(serialized).not.toContain('postgresql://');
        expect(serialized).not.toContain('stack');
      } finally {
        env.NODE_ENV = originalNodeEnv;
      }
    });
  });

  describe('CORS and cost-engine rate limiting', () => {
    it('allows configured origin and does not grant CORS headers to untrusted origins', async () => {
      const allowed = await request(app).get('/api/health').set('Origin', env.clientOrigins[0]);
      expect(allowed.headers['access-control-allow-origin']).toBe(env.clientOrigins[0]);

      const disallowed = await request(app)
        .get('/api/health')
        .set('Origin', 'https://untrusted-attacker.example');
      expect(disallowed.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('enforces per-IP rate limiting on POST /api/cost-engine/analyze', async () => {
      costEngineRateLimiter.reset();
      for (let i = 0; i < env.COST_ENGINE_RATE_LIMIT_MAX_REQUESTS; i += 1) {
        const res = await request(app).post('/api/cost-engine/analyze').send({ workloads: [] });
        expect(res.status).toBe(400);
      }

      const limited = await request(app).post('/api/cost-engine/analyze').send({ workloads: [] });
      expect(limited.status).toBe(429);
      expect(limited.body.error.code).toBe('COST_ENGINE_RATE_LIMIT_EXCEEDED');
      expect(limited.headers['retry-after']).toBeDefined();
    });
  });
});
