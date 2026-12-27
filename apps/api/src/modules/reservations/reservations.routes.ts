import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { authenticate } from '../../middleware/auth';
import { AppError } from '../../middleware/errorHandler';
import { cancelReservation, createReservation, processSandboxPayment } from './reservations.service';

export const reservationsRouter = Router();

const createReservationSchema = z.object({
  holdId: z.string().uuid(),
  guestsCount: z.number().int().positive().max(50),
  idempotencyKey: z.string().min(8).max(128),
  guests: z
    .array(
      z.object({
        fullName: z.string().min(2).max(120),
        email: z.string().email(),
        phone: z.string().min(6).max(30).optional(),
        isPrimary: z.boolean().optional(),
      })
    )
    .min(1),
});

reservationsRouter.post('/', authenticate, async (req, res, next) => {
  try {
    const body = createReservationSchema.parse(req.body);
    const reservation = await createReservation({
      ...body,
      userId: req.user!.sub,
    });
    res.status(201).json({ success: true, data: reservation, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

reservationsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const isStaff = req.user!.role === UserRole.ADMIN || req.user!.role === UserRole.SUPPORT_AGENT;
    const where = isStaff ? {} : { userId: req.user!.sub };

    const items = await prisma.reservation.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        property: { select: { id: true, name: true, city: true, country: true } },
        roomType: { select: { id: true, name: true } },
        payments: true,
        cancellation: { include: { refund: true } },
      },
      take: 50,
    });
    res.json({ success: true, data: items, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

reservationsRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    const reservation = await prisma.reservation.findUnique({
      where: { id: String(req.params.id) },
      include: {
        property: true,
        roomType: true,
        guests: true,
        payments: true,
        cancellation: { include: { refund: true } },
      },
    });
    if (!reservation) {
      throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
    }
    const isAllowed =
      reservation.userId === req.user!.sub ||
      req.user!.role === UserRole.ADMIN ||
      req.user!.role === UserRole.SUPPORT_AGENT ||
      (req.user!.role === UserRole.PROPERTY_MANAGER && reservation.property.managerId === req.user!.sub);

    if (!isAllowed) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this reservation');
    }
    res.json({ success: true, data: reservation, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

reservationsRouter.post('/:id/pay', authenticate, async (req, res, next) => {
  try {
    const body = z
      .object({
        simulateOutcome: z.enum(['SUCCEEDED', 'FAILED']).default('SUCCEEDED'),
      })
      .parse(req.body ?? {});

    const updated = await processSandboxPayment(String(req.params.id), req.user!.sub, body.simulateOutcome);
    res.json({ success: true, data: updated, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

reservationsRouter.post('/:id/cancel', authenticate, async (req, res, next) => {
  try {
    const body = z
      .object({
        reason: z.string().min(3).max(500).default('Traveler requested cancellation'),
      })
      .parse(req.body ?? {});

    const updated = await cancelReservation(String(req.params.id), req.user!.sub, req.user!.role, body.reason);
    res.json({ success: true, data: updated, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
