import { createApp } from './app';
import { env } from './config/env';
import { logger } from './lib/logger';
import { prisma } from './lib/prisma';
import { closeRedis } from './lib/redis';
import { startHoldSweeper, stopHoldSweeper } from './workers/holdSweeper';
import { startBullWorkers, stopBullWorkers } from './workers/queues';

const app = createApp();

const server = app.listen(env.PORT, () => {
  logger.info({ port: env.PORT }, 'TripSphere API listening');
  startHoldSweeper();
  startBullWorkers();
});

async function shutdown(signal: string) {
  logger.info({ signal }, 'Graceful shutdown initiated');
  stopHoldSweeper();
  await stopBullWorkers();
  server.close(async () => {
    await prisma.$disconnect();
    await closeRedis();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
