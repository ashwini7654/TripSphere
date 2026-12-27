import { logger } from '../lib/logger';
import { expireStaleHolds } from '../modules/holds/holds.service';

let timer: NodeJS.Timeout | null = null;

export function startHoldSweeper(intervalMs = 30_000): void {
  if (timer) return;
  timer = setInterval(async () => {
    try {
      const count = await expireStaleHolds();
      if (count > 0) {
        logger.info({ expiredHolds: count }, 'Released stale inventory holds');
      }
    } catch (err) {
      logger.warn({ err }, 'Hold sweeper iteration failed');
    }
  }, intervalMs);
}

export function stopHoldSweeper(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
