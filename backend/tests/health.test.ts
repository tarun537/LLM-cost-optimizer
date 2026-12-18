import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import * as prismaConfig from '../src/config/prisma';

describe('Backend API foundation and health endpoints', () => {
  const app = createApp();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('GET /api/health returns 200 and expected health payload', async () => {
    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('LLM Cost Optimizer API is running');
    expect(typeof response.body.timestamp).toBe('string');
    expect(Number.isNaN(Date.parse(response.body.timestamp))).toBe(false);
  });

  it('GET /api/health/ready returns 200 when database is available', async () => {
    const healthSpy = vi.spyOn(prismaConfig, 'checkDatabaseHealth').mockResolvedValueOnce(true);

    const response = await request(app).get('/api/health/ready');

    expect(healthSpy).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.database).toBe('connected');
    expect(response.body.message).toBe('Database connection is ready');
    expect(typeof response.body.timestamp).toBe('string');
  });

  it('GET /api/health/ready returns 503 without exposing secrets when database is unavailable', async () => {
    const healthSpy = vi.spyOn(prismaConfig, 'checkDatabaseHealth').mockResolvedValueOnce(false);

    const response = await request(app).get('/api/health/ready');

    expect(healthSpy).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(503);
    expect(response.body.success).toBe(false);
    expect(response.body.error).toEqual({
      code: 'DATABASE_UNAVAILABLE',
      message: 'Database connection is unavailable',
    });
    expect(JSON.stringify(response.body)).not.toContain('postgresql://');
    expect(JSON.stringify(response.body)).not.toContain('stack');
  });

  it('returns 404 JSON error for unknown routes', async () => {
    const response = await request(app).get('/api/does-not-exist');

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('ROUTE_NOT_FOUND');
    expect(typeof response.body.timestamp).toBe('string');
  });

  it('returns 501 Not Implemented for future module routes', async () => {
    const response = await request(app).get('/api/workloads');

    expect(response.status).toBe(501);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('NOT_IMPLEMENTED');
  });

  it('returns 400 INVALID_JSON for malformed JSON payloads', async () => {
    const response = await request(app)
      .post('/api/health')
      .set('Content-Type', 'application/json')
      .send('{"invalid": json');

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });
});
