import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { authenticate, requireRole } from '../../middleware/auth';
import { createInventoryHold, releaseInventoryHold } from './holds.service';

export const holdsRouter = Router();

holdsRouter.get(
  '/',
  authenticate,
  requireRole(UserRole.SUPPORT_AGENT, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const holds = await prisma.inventoryHold.findMany({
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          user: { select: { email: true, fullName: true } },
          roomType: {
            select: {
              name: true,
              property: { select: { name: true, city: true } },
            },
          },
        },
      });
      res.json({ success: true, data: holds, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  }
);

const createHoldSchema = z.object({
  roomTypeId: z.string().uuid(),
  checkInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  checkOutDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  units: z.number().int().positive().max(10).default(1),
  idempotencyKey: z.string().min(8).max(128),
});

holdsRouter.post('/', authenticate, async (req, res, next) => {
  try {
    const body = createHoldSchema.parse(req.body);
    const hold = await createInventoryHold({
      ...body,
      userId: req.user!.sub,
    });
    res.status(201).json({ success: true, data: hold, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

holdsRouter.post('/:id/release', authenticate, async (req, res, next) => {
  try {
    const isAdminOrSupport =
      req.user!.role === UserRole.ADMIN || req.user!.role === UserRole.SUPPORT_AGENT;
    const hold = await releaseInventoryHold(String(req.params.id), req.user!.sub, isAdminOrSupport);
    res.json({ success: true, data: hold, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
