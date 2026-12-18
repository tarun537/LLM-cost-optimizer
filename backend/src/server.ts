import { createApp } from './app';
import { env } from './config/env';
import { disconnectPrisma } from './config/prisma';

const app = createApp();

const server = app.listen(env.PORT, () => {
  console.log(`LLM Cost Optimizer API listening on port ${env.PORT} (${env.NODE_ENV})`);
});

let isShuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (isShuttingDown) {
    return;
  }
  isShuttingDown = true;

  console.log(`Received ${signal}. Shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error('Graceful shutdown timed out. Forcing exit.');
    process.exit(1);
  }, 10000);
  forceExitTimer.unref();

  server.close(async (closeError) => {
    try {
      await disconnectPrisma();
      if (closeError) {
        console.error('Error closing HTTP server:', closeError.message);
        process.exit(1);
      }
      process.exit(0);
    } catch (disconnectError) {
      console.error(
        'Error disconnecting Prisma:',
        disconnectError instanceof Error ? disconnectError.message : 'Unknown error',
      );
      process.exit(1);
    }
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});

process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
