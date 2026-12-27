import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../../lib/prisma';
import { authenticate, requireRole } from '../../middleware/auth';
import { AppError } from '../../middleware/errorHandler';

export const integrationsRouter = Router();

const CITY_COORDS: Record<string, { latitude: number; longitude: number; country: string }> = {
  goa: { latitude: 15.5494, longitude: 73.7535, country: 'India' },
  kyoto: { latitude: 35.0037, longitude: 135.7785, country: 'Japan' },
  zermatt: { latitude: 46.0207, longitude: 7.7491, country: 'Switzerland' },
  paris: { latitude: 48.8566, longitude: 2.3522, country: 'France' },
  tokyo: { latitude: 35.6762, longitude: 139.6503, country: 'Japan' },
};

integrationsRouter.get('/geocode', (req, res) => {
  const city = String(req.query.city ?? '').trim();
  const match = CITY_COORDS[city.toLowerCase()];
  res.json({
    success: true,
    data: match
      ? { city, ...match, source: 'sandbox-geocoder' }
      : { city, latitude: 0, longitude: 0, country: 'Unknown', source: 'sandbox-fallback' },
    requestId: req.requestId,
  });
});

integrationsRouter.post(
  '/provider-sync',
  authenticate,
  requireRole(UserRole.PROPERTY_MANAGER, UserRole.ADMIN),
  async (req, res, next) => {
    try {
      const body = z
        .object({
          propertyId: z.string().uuid(),
          externalProvider: z.string().default('mock-pms'),
        })
        .parse(req.body);

      const property = await prisma.property.findUnique({ where: { id: body.propertyId } });
      if (!property) {
        throw new AppError(404, 'PROPERTY_NOT_FOUND', 'Property not found');
      }

      await prisma.auditLog.create({
        data: {
          actorUserId: req.user!.sub,
          entityType: 'PROPERTY',
          entityId: property.id,
          action: 'PROVIDER_INVENTORY_SYNCED',
          metadata: { externalProvider: body.externalProvider },
          requestId: req.requestId,
        },
      });

      res.json({
        success: true,
        data: { propertyId: property.id, provider: body.externalProvider, syncedAt: new Date().toISOString() },
        requestId: req.requestId,
      });
    } catch (err) {
      next(err);
    }
  }
);
