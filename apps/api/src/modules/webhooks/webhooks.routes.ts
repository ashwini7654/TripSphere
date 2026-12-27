import crypto from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/errorHandler';
import { processSandboxPayment } from '../reservations/reservations.service';

export const webhooksRouter = Router();

const paymentWebhookSchema = z.object({
  eventId: z.string().min(4),
  eventType: z.enum(['payment.succeeded', 'payment.failed']),
  reservationId: z.string().uuid(),
  userId: z.string().uuid(),
  providerRef: z.string().min(4),
});

export function signWebhookPayload(payload: string): string {
  return crypto.createHmac('sha256', env.PAYMENT_WEBHOOK_SECRET).update(payload).digest('hex');
}

webhooksRouter.post('/payments', async (req, res, next) => {
  try {
    const signature = req.header('x-webhook-signature');
    const rawBody = JSON.stringify(req.body);
    const expectedSig = signWebhookPayload(rawBody);

    if (
      !signature ||
      signature.length !== expectedSig.length ||
      !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))
    ) {
      throw new AppError(401, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook signature verification failed');
    }

    const event = paymentWebhookSchema.parse(req.body);
    const payloadHash = crypto.createHash('sha256').update(rawBody).digest('hex');

    // Deduplicate webhook events by (provider, eventId)
    const existing = await prisma.webhookEvent.findUnique({
      where: { provider_eventId: { provider: 'sandbox_pay', eventId: event.eventId } },
    });
    if (existing) {
      res.json({
        success: true,
        data: { deduplicated: true, eventId: event.eventId },
        requestId: req.requestId,
      });
      return;
    }

    await prisma.webhookEvent.create({
      data: {
        provider: 'sandbox_pay',
        eventId: event.eventId,
        eventType: event.eventType,
        payloadHash,
        processedAt: new Date(),
      },
    });

    const outcome = event.eventType === 'payment.succeeded' ? 'SUCCEEDED' : 'FAILED';
    const reservation = await processSandboxPayment(
      event.reservationId,
      event.userId,
      outcome,
      event.providerRef
    );

    res.json({
      success: true,
      data: { deduplicated: false, reservationStatus: reservation.status },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});
