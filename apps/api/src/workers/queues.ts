import { Queue, Worker } from 'bullmq';
import { env } from '../config/env';
import { logger } from '../lib/logger';
import { sendBookingEmail, SendBookingEmailInput } from '../lib/mailer';
import { expireHoldById } from '../modules/holds/holds.service';

const connection = { url: env.REDIS_URL, maxRetriesPerRequest: null };

let holdQueue: Queue | null = null;
let emailQueue: Queue | null = null;
let holdWorker: Worker | null = null;
let emailWorker: Worker | null = null;

function ensureQueues() {
  if (env.NODE_ENV === 'test') return;
  if (!holdQueue) {
    holdQueue = new Queue('hold-expiry', { connection });
    holdQueue.on('error', (err) => logger.warn({ err: err.message }, 'BullMQ holdQueue error'));
  }
  if (!emailQueue) {
    emailQueue = new Queue('notifications', { connection });
    emailQueue.on('error', (err) => logger.warn({ err: err.message }, 'BullMQ emailQueue error'));
  }
}

export async function scheduleHoldExpiry(holdId: string, delayMs: number): Promise<void> {
  if (env.NODE_ENV === 'test') return;
  try {
    ensureQueues();
    await holdQueue?.add(
      'expire-hold',
      { holdId },
      { delay: Math.max(1000, delayMs), jobId: `expire_${holdId}`, removeOnComplete: true, attempts: 3 }
    );
  } catch (err) {
    logger.warn({ err, holdId }, 'Failed to enqueue BullMQ hold expiry; sweeper will handle it');
  }
}

export async function enqueueBookingEmail(input: SendBookingEmailInput): Promise<void> {
  if (env.NODE_ENV === 'test') return;
  try {
    ensureQueues();
    if (emailQueue) {
      await emailQueue.add('send-email', input, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
      });
      return;
    }
  } catch (err) {
    logger.warn({ err }, 'Failed to enqueue email job; sending inline');
  }
  await sendBookingEmail(input).catch(() => undefined);
}

export function startBullWorkers(): void {
  if (env.NODE_ENV === 'test') return;
  ensureQueues();

  if (!holdWorker) {
    holdWorker = new Worker(
      'hold-expiry',
      async (job) => {
        const { holdId } = job.data as { holdId: string };
        await expireHoldById(holdId);
      },
      { connection }
    );
    holdWorker.on('error', (err) => logger.warn({ err: err.message }, 'holdWorker error'));
  }

  if (!emailWorker) {
    emailWorker = new Worker(
      'notifications',
      async (job) => {
        await sendBookingEmail(job.data as SendBookingEmailInput);
      },
      { connection }
    );
    emailWorker.on('error', (err) => logger.warn({ err: err.message }, 'emailWorker error'));
  }
}

export async function stopBullWorkers(): Promise<void> {
  await Promise.allSettled([
    holdWorker?.close(),
    emailWorker?.close(),
    holdQueue?.close(),
    emailQueue?.close(),
  ]);
  holdWorker = null;
  emailWorker = null;
  holdQueue = null;
  emailQueue = null;
}
