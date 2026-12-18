import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { errorHandler } from '../src/middleware/errorHandler';
import { validateRequest } from '../src/middleware/validateRequest';
import { AppError } from '../src/utils/appError';

describe('Request validation and error handling middleware', () => {
  function createTestApp() {
    const app = express();
    app.use(express.json());

    app.post(
      '/test/items/:id',
      validateRequest({
        params: z.object({ id: z.string().uuid() }),
        body: z.object({
          name: z.string().trim().min(1),
          count: z.number().int().positive(),
        }),
      }),
      (req, res) => {
        res.status(200).json({
          success: true,
          params: req.params,
          body: req.body,
        });
      },
    );

    app.get('/test/app-error', (_req, _res, next) => {
      next(new AppError('Resource conflict', 409, 'RESOURCE_CONFLICT'));
    });

    app.get('/test/unhandled', (_req, _res, next) => {
      next(new Error('Unexpected failure'));
    });

    app.use(errorHandler);
    return app;
  }

  it('allows valid params and body through validateRequest', async () => {
    const app = createTestApp();
    const validId = '550e8400-e29b-41d4-a716-446655440000';

    const response = await request(app)
      .post(`/test/items/${validId}`)
      .send({ name: '  Classifier  ', count: 5 });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.body).toEqual({ name: 'Classifier', count: 5 });
  });

  it('returns consistent 400 VALIDATION_ERROR for invalid body or params', async () => {
    const app = createTestApp();

    const response = await request(app)
      .post('/test/items/not-a-uuid')
      .send({ name: '', count: -3 });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.message).toBe('Request validation failed');
    expect(response.body.error.details).toBeDefined();
    expect(typeof response.body.timestamp).toBe('string');
  });

  it('formats AppError consistently', async () => {
    const app = createTestApp();

    const response = await request(app).get('/test/app-error');

    expect(response.status).toBe(409);
    expect(response.body.success).toBe(false);
    expect(response.body.error).toEqual({
      code: 'RESOURCE_CONFLICT',
      message: 'Resource conflict',
    });
  });

  it('formats unhandled errors consistently without leaking stack traces', async () => {
    const app = createTestApp();

    const response = await request(app).get('/test/unhandled');

    expect(response.status).toBe(500);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(response.body.error.stack).toBeUndefined();
  });
});
