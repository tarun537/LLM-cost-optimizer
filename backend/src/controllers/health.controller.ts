import { Request, Response } from 'express';
import { checkDatabaseHealth } from '../config/prisma';

export function getHealth(_req: Request, res: Response): void {
  res.status(200).json({
    success: true,
    message: 'LLM Cost Optimizer API is running',
    timestamp: new Date().toISOString(),
  });
}

export async function getReadiness(_req: Request, res: Response): Promise<void> {
  const isDatabaseReady = await checkDatabaseHealth();
  const timestamp = new Date().toISOString();

  if (!isDatabaseReady) {
    res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Database connection is unavailable',
      },
      timestamp,
    });
    return;
  }

  res.status(200).json({
    success: true,
    message: 'Database connection is ready',
    database: 'connected',
    timestamp,
  });
}
