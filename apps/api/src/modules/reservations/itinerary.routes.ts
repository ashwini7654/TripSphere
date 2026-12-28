import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { authenticate } from '../../middleware/auth';
import { AppError } from '../../middleware/errorHandler';

export const itineraryRouter = Router();

itineraryRouter.get('/:bookingCode', authenticate, async (req, res, next) => {
  try {
    const bookingCode = String(req.params.bookingCode).trim().toUpperCase();
    const reservation = await prisma.reservation.findUnique({
      where: { bookingCode },
      include: {
        property: {
          select: {
            id: true,
            name: true,
            city: true,
            country: true,
            address: true,
            checkInTime: true,
            checkOutTime: true,
            managerId: true,
          },
        },
        roomType: { select: { id: true, name: true, description: true } },
        guests: true,
        payments: {
          select: { id: true, amountCents: true, currency: true, status: true, createdAt: true },
        },
        cancellation: { include: { refund: true } },
      },
    });

    if (!reservation) {
      throw new AppError(404, 'ITINERARY_NOT_FOUND', 'Itinerary not found for this booking code');
    }

    const isAllowed =
      reservation.userId === req.user!.sub ||
      req.user!.role === UserRole.ADMIN ||
      req.user!.role === UserRole.SUPPORT_AGENT ||
      (req.user!.role === UserRole.PROPERTY_MANAGER &&
        reservation.property.managerId === req.user!.sub);

    if (!isAllowed) {
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this itinerary');
    }

    res.json({ success: true, data: reservation, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
