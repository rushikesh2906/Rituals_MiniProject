import http from 'node:http';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { initSocketServer } from './integrations/socket.js';
import { startDeadlineWorker } from './jobs/deadlineWorker.js';
import { startOutboxWorker } from './jobs/outboxWorker.js';
import { authService } from './services/authService.js';

async function bootstrap() {
  await connectDatabase();
  const adminProvisioned = await authService.ensureConfiguredAdmin();
  if (adminProvisioned) {
    logger.info('Configured administrator account provisioned', { tenantId: env.adminTenantId });
  }

  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);

  const deadlineTimer = startDeadlineWorker(env.deadlineWorkerIntervalMs);
  const outboxTimer = startOutboxWorker(env.outboxWorkerIntervalMs);

  server.listen(env.port, () => {
    logger.info(`Rituals backend listening on port ${env.port}`, { env: env.nodeEnv });
  });

  const shutdown = async (signal) => {
    logger.info('Shutting down gracefully', { signal });
    clearInterval(deadlineTimer);
    clearInterval(outboxTimer);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.error('Failed to start server', { errorMessage: err.message, stack: err.stack });
  process.exit(1);
});
