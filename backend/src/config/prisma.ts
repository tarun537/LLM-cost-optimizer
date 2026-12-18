import { PrismaClient } from '@prisma/client';
import { env } from './env';

let prismaClient: PrismaClient | null = null;

/**
 * Lazily instantiates a singleton PrismaClient so stateless endpoints
 * (such as GET /api/health) can run without an active database connection,
 * while database-backed routes reuse the same connection pool.
 */
export function getPrismaClient(): PrismaClient {
  if (!prismaClient) {
    prismaClient = new PrismaClient({
      log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }
  return prismaClient;
}

/**
 * Verifies PostgreSQL connectivity using a lightweight query.
 * Never throws or exposes connection strings to callers.
 */
export async function checkDatabaseHealth(): Promise<boolean> {
  if (!env.DATABASE_URL) {
    return false;
  }

  try {
    const client = getPrismaClient();
    await client.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

export async function disconnectPrisma(): Promise<void> {
  if (prismaClient) {
    await prismaClient.$disconnect();
    prismaClient = null;
  }
}

/**
 * Test helper to reset the cached PrismaClient singleton between test cases.
 */
export function resetPrismaClientForTest(): void {
  prismaClient = null;
}
