import { Router } from 'express';
import { CancellationPolicyType, UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { authenticate, requireRole } from '../../middleware/auth';
import { AppError } from '../../middleware/errorHandler';
import { getPricingQuote } from '../pricing/pricing.client';

export const propertiesRouter = Router();

propertiesRouter.post('/quote', async (req, res, next) => {
  try {
    const body = z
      .object({
        roomTypeId: z.string().uuid(),
        checkInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        checkOutDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        units: z.number().int().positive().max(10).default(1),
        guestsCount: z.number().int().positive().max(50).default(2),
      })
      .parse(req.body);

    const roomType = await prisma.roomType.findUnique({
      where: { id: body.roomTypeId },
      include: { ratePlans: true },
    });
    if (!roomType) {
      throw new AppError(404, 'ROOM_TYPE_NOT_FOUND', 'Room type not found');
    }

    const quote = await getPricingQuote({
      basePriceCents: roomType.basePriceCents,
      checkInDate: body.checkInDate,
      checkOutDate: body.checkOutDate,
      units: body.units,
      guestsCount: body.guestsCount,
      includedGuestsPerUnit: roomType.maxGuests,
      currency: roomType.currency,
      ratePlans: roomType.ratePlans.map((rp) => ({
        name: rp.name,
        startDate: rp.startDate.toISOString().slice(0, 10),
        endDate: rp.endDate.toISOString().slice(0, 10),
        priceMultiplier: rp.priceMultiplier,
        discountPercent: rp.discountPercent,
      })),
    });

    res.json({ success: true, data: quote, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

const listQuerySchema = z.object({
  city: z.string().optional(),
  guests: z.coerce.number().int().positive().default(1),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(12),
});

propertiesRouter.get('/', async (req, res, next) => {
  try {
    const query = listQuerySchema.parse(req.query);
    const skip = (query.page - 1) * query.limit;

    const where = {
      isPublished: true,
      ...(query.city
        ? {
            OR: [
              { city: { contains: query.city, mode: 'insensitive' as const } },
              { country: { contains: query.city, mode: 'insensitive' as const } },
            ],
          }
        : {}),
      roomTypes: {
        some: {
          maxGuests: { gte: query.guests },
        },
      },
    };

    const [items, total] = await Promise.all([
      prisma.property.findMany({
        where,
        skip,
        take: query.limit,
        orderBy: { starRating: 'desc' },
        include: {
          roomTypes: {
            where: { maxGuests: { gte: query.guests } },
            orderBy: { basePriceCents: 'asc' },
          },
        },
      }),
      prisma.property.count({ where }),
    ]);

    res.json({
      success: true,
      data: items,
      meta: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) },
      requestId: req.requestId,
    });
  } catch (err) {
    next(err);
  }
});

propertiesRouter.get(
  '/mine',
  authenticate,
  requireRole(UserRole.PROPERTY_MANAGER, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const where = req.user!.role === UserRole.ADMIN ? {} : { managerId: req.user!.sub };
      const items = await prisma.property.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        include: {
          roomTypes: {
            include: { ratePlans: true },
          },
        },
      });
      res.json({ success: true, data: items, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  }
);

propertiesRouter.get(
  '/reservations',
  authenticate,
  requireRole(UserRole.PROPERTY_MANAGER, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const where =
        req.user!.role === UserRole.ADMIN ? {} : { property: { managerId: req.user!.sub } };
      const items = await prisma.reservation.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          property: { select: { id: true, name: true, city: true } },
          roomType: { select: { id: true, name: true } },
          user: { select: { fullName: true, email: true } },
        },
      });
      res.json({ success: true, data: items, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  }
);

propertiesRouter.get('/:id', async (req, res, next) => {
  try {
    const property = await prisma.property.findUnique({
      where: { id: req.params.id },
      include: {
        roomTypes: {
          include: {
            ratePlans: true,
          },
        },
      },
    });
    if (!property) {
      throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
    }
    res.json({ success: true, data: property, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

propertiesRouter.get('/:id/availability', async (req, res, next) => {
  try {
    const q = z
      .object({
        checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        units: z.coerce.number().int().positive().default(1),
      })
      .parse(req.query);

    const start = new Date(`${q.checkIn}T00:00:00.000Z`);
    const end = new Date(`${q.checkOut}T00:00:00.000Z`);
    if (end <= start) {
      throw new AppError(400, 'INVALID_DATES', 'checkOut must be after checkIn');
    }

    const roomTypes = await prisma.roomType.findMany({
      where: { propertyId: req.params.id },
      include: {
        inventory: {
          where: { date: { gte: start, lt: end } },
          orderBy: { date: 'asc' },
        },
      },
    });

    const nights = Math.round((end.getTime() - start.getTime()) / 86400000);
    const availability = roomTypes.map((rt) => {
      const hasAllDays = rt.inventory.length === nights;
      const minAvailable = hasAllDays
        ? Math.min(...rt.inventory.map((row) => row.totalUnits - row.heldUnits - row.bookedUnits))
        : 0;
      return {
        roomTypeId: rt.id,
        name: rt.name,
        maxGuests: rt.maxGuests,
        basePriceCents: rt.basePriceCents,
        currency: rt.currency,
        availableUnits: Math.max(0, minAvailable),
        isAvailable: hasAllDays && minAvailable >= q.units,
      };
    });

    res.json({ success: true, data: availability, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});

const createPropertySchema = z.object({
  name: z.string().min(3).max(160),
  city: z.string().min(2).max(100),
  country: z.string().min(2).max(100),
  address: z.string().min(5).max(255),
  description: z.string().min(10).max(2000),
  imageUrl: z.string().trim().min(1).max(3_000_000).optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  amenities: z.array(z.string()).default([]),
  cancellationPolicy: z.nativeEnum(CancellationPolicyType).default(CancellationPolicyType.MODERATE),
});

propertiesRouter.post(
  '/',
  authenticate,
  requireRole(UserRole.PROPERTY_MANAGER, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const body = createPropertySchema.parse(req.body);
      const slug = `${body.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
      const property = await prisma.property.create({
        data: {
          ...body,
          slug,
          managerId: req.user!.sub,
        },
      });
      res.status(201).json({ success: true, data: property, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  }
);

const createRoomSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().min(5).max(1000),
  maxGuests: z.number().int().positive().max(20),
  basePriceCents: z.number().int().positive(),
  totalUnits: z.number().int().positive().max(500),
  amenities: z.array(z.string()).default([]),
});

propertiesRouter.post(
  '/:id/room-types',
  authenticate,
  requireRole(UserRole.PROPERTY_MANAGER, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const property = await prisma.property.findUnique({ where: { id: String(req.params.id) } });
      if (!property) {
        throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
      }
      if (req.user!.role !== UserRole.ADMIN && property.managerId !== req.user!.sub) {
        throw new AppError(403, 'FORBIDDEN', 'You do not manage this property');
      }

      const body = createRoomSchema.parse(req.body);
      const today = new Date();
      const roomType = await prisma.$transaction(async (tx) => {
        const created = await tx.roomType.create({
          data: { ...body, propertyId: property.id },
        });
        const rows = Array.from({ length: 90 }, (_, i) => ({
          roomTypeId: created.id,
          date: new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + i)),
          totalUnits: created.totalUnits,
          heldUnits: 0,
          bookedUnits: 0,
        }));
        await tx.roomInventory.createMany({ data: rows });
        return created;
      });

      res.status(201).json({ success: true, data: roomType, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  }
);

const updateInventorySchema = z.object({
  roomTypeId: z.string().uuid(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalUnits: z.number().int().positive().max(500),
});

propertiesRouter.put(
  '/:id/inventory',
  authenticate,
  requireRole(UserRole.PROPERTY_MANAGER, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const propertyId = String(req.params.id);
      const property = await prisma.property.findUnique({ where: { id: propertyId } });
      if (!property) {
        throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
      }
      if (req.user!.role !== UserRole.ADMIN && property.managerId !== req.user!.sub) {
        throw new AppError(403, 'FORBIDDEN', 'You do not manage this property');
      }

      const body = updateInventorySchema.parse(req.body);
      const start = new Date(`${body.startDate}T00:00:00.000Z`);
      const end = new Date(`${body.endDate}T00:00:00.000Z`);
      if (end < start) {
        throw new AppError(400, 'INVALID_DATES', 'endDate must be on or after startDate');
      }

      const updated = await prisma.$transaction(async (tx) => {
        const rows = await tx.roomInventory.findMany({
          where: { roomTypeId: body.roomTypeId, date: { gte: start, lte: end } },
        });
        for (const row of rows) {
          if (body.totalUnits < row.heldUnits + row.bookedUnits) {
            throw new AppError(
              409,
              'INVENTORY_BELOW_COMMITTED',
              `Cannot set totalUnits (${body.totalUnits}) below held+booked (${row.heldUnits + row.bookedUnits}) on ${row.date.toISOString().slice(0, 10)}`
            );
          }
        }
        return tx.roomInventory.updateMany({
          where: { roomTypeId: body.roomTypeId, date: { gte: start, lte: end } },
          data: { totalUnits: body.totalUnits },
        });
      });

      res.json({ success: true, data: { updatedDays: updated.count }, requestId: req.requestId });
    } catch (err) {
      next(err);
    }
  }
);
