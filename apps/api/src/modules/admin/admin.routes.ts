import { Router } from 'express';
import { ReservationStatus, UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { authenticate, requireRole } from '../../middleware/auth';
import { AppError } from '../../middleware/errorHandler';
import { expireStaleHolds } from '../holds/holds.service';

export const adminRouter = Router();

adminRouter.use(authenticate, requireRole(UserRole.ADMIN));

adminRouter.get('/overview', async (req, res, next) => {
  try {
    const [usersCount, propertiesCount, activeHoldsCount, reservationsByStatus, revenueAgg] =
      await Promise.all([
        prisma.user.count(),
        prisma.property.count(),
        prisma.inventoryHold.count({ where: { status: 'ACTIVE' } }),
        prisma.reservation.groupBy({
          by: ['status'],
          _count: { _all: true },
        }),
        prisma.reservation.aggregate({
          where: { status: ReservationStatus.CONFIRMED },
          _sum: { totalAmountCents: true },
        }),
      ]);

    res.json({
      success: true,
      data: {
        usersCount,
        propertiesCount,
        activeHoldsCount,
        confirmedRevenueCents: revenueAgg._sum.totalAmountCents ?? 0,
        reservationsByStatus: reservationsByStatus.map((r) => ({
          status: r.status,
          count: r._count._all,
        })),
      },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/users', async (req, res, next) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
    });
    res.json({ success: true, data: users, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/users/:id', async (req, res, next) => {
  try {
    const body = z
      .object({
        isActive: z.boolean().optional(),
        role: z.nativeEnum(UserRole).optional(),
      })
      .parse(req.body);

    const targetId = String(req.params.id);
    const existing = await prisma.user.findUnique({ where: { id: targetId } });
    if (!existing) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
    }

    const updated = await prisma.user.update({
      where: { id: targetId },
      data: body,
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        isActive: true,
      },
    });

    await prisma.auditLog.create({
      data: {
        actorUserId: req.user!.sub,
        entityType: 'USER',
        entityId: updated.id,
        action: 'ADMIN_USER_UPDATED',
        metadata: body,
        requestId: req.requestId,
      },
    });

    res.json({ success: true, data: updated, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (req, res, next) => {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        actor: { select: { email: true, fullName: true, role: true } },
      },
    });
    res.json({ success: true, data: logs, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/sweep-holds', async (req, res, next) => {
  try {
    const releasedCount = await expireStaleHolds();
    await prisma.auditLog.create({
      data: {
        actorUserId: req.user!.sub,
        entityType: 'SYSTEM',
        entityId: 'hold_sweeper',
        action: 'MANUAL_HOLD_SWEEP',
        metadata: { releasedCount },
        requestId: req.requestId,
      },
    });
    res.json({ success: true, data: { releasedCount }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
