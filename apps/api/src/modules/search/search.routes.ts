import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';
import { getRedis } from '../../lib/redis';

export const searchRouter = Router();

const searchQuerySchema = z.object({
  city: z.string().optional(),
  checkIn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  checkOut: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  guests: z.coerce.number().int().positive().default(1),
  units: z.coerce.number().int().positive().default(1),
  maxPriceCents: z.coerce.number().int().positive().optional(),
  minStarRating: z.coerce.number().min(0).max(5).default(0),
  amenities: z.string().optional(),
});

searchRouter.get('/', async (req, res, next) => {
  try {
    const q = searchQuerySchema.parse(req.query);
    const amenities = q.amenities
      ? q.amenities
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const upstream = await fetch(`${env.PRICING_SEARCH_URL}/api/v1/search`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        city: q.city || null,
        check_in_date: q.checkIn || null,
        check_out_date: q.checkOut || null,
        guests: q.guests,
        units: q.units,
        max_price_cents: q.maxPriceCents ?? null,
        min_star_rating: q.minStarRating,
        required_amenities: amenities,
      }),
      signal: AbortSignal.timeout(3000),
    });

    if (!upstream.ok) {
      throw new Error(`Search service responded with ${upstream.status}`);
    }

    const ranked = await upstream.json();
    res.json({ success: true, data: ranked, requestId: req.requestId });
  } catch (err) {
    logger.warn({ err }, 'Search proxy failed');
    next(err);
  }
});

searchRouter.get('/destinations', async (req, res, next) => {
  try {
    const cacheKey = 'tripsphere:analytics:destinations';
    const redis = getRedis();
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        res.json({
          success: true,
          data: JSON.parse(cached),
          meta: { cached: true },
          requestId: req.requestId,
        });
        return;
      }
    } catch {
      // Redis optional
    }

    const upstream = await fetch(`${env.PRICING_SEARCH_URL}/api/v1/analytics/destinations`, {
      signal: AbortSignal.timeout(3000),
    });
    if (!upstream.ok) {
      throw new Error(`Analytics service responded with ${upstream.status}`);
    }
    const stats = await upstream.json();

    try {
      await redis.set(cacheKey, JSON.stringify(stats), 'EX', 60);
    } catch {
      // Redis optional
    }

    res.json({ success: true, data: stats, meta: { cached: false }, requestId: req.requestId });
  } catch (err) {
    next(err);
  }
});
