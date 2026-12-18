import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env';
import {
  checkDatabaseHealth,
  disconnectPrisma,
  getPrismaClient,
  resetPrismaClientForTest,
} from '../src/config/prisma';

describe('Prisma client and database health service', () => {
  const originalDatabaseUrl = env.DATABASE_URL;

  beforeEach(() => {
    resetPrismaClientForTest();
  });

  afterEach(async () => {
    env.DATABASE_URL = originalDatabaseUrl;
    vi.restoreAllMocks();
    resetPrismaClientForTest();
  });

  it('returns the same PrismaClient singleton instance across calls', () => {
    const first = getPrismaClient();
    const second = getPrismaClient();

    expect(first).toBe(second);
  });

  it('checkDatabaseHealth returns false when DATABASE_URL is not configured', async () => {
    env.DATABASE_URL = undefined;

    const healthy = await checkDatabaseHealth();
    expect(healthy).toBe(false);
  });

  it('checkDatabaseHealth returns true when $queryRaw succeeds', async () => {
    env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/meterline';
    const client = getPrismaClient();
    const querySpy = vi.spyOn(client, '$queryRaw').mockResolvedValueOnce([{ '?column?': 1 }]);

    const healthy = await checkDatabaseHealth();

    expect(querySpy).toHaveBeenCalledTimes(1);
    expect(healthy).toBe(true);
  });

  it('checkDatabaseHealth catches database errors and returns false', async () => {
    env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/meterline';
    const client = getPrismaClient();
    vi.spyOn(client, '$queryRaw').mockRejectedValueOnce(new Error('Connection refused'));

    const healthy = await checkDatabaseHealth();
    expect(healthy).toBe(false);
  });

  it('disconnectPrisma calls $disconnect when a client has been initialized', async () => {
    const client = getPrismaClient();
    const disconnectSpy = vi.spyOn(client, '$disconnect').mockResolvedValueOnce();

    await disconnectPrisma();

    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });
});
