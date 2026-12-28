import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { prisma } from './lib/prisma';
import { errorHandler } from './middleware/errorHandler';
import { createRateLimiter } from './middleware/rateLimit';
import { requestIdMiddleware } from './middleware/requestId';
import { adminRouter } from './modules/admin/admin.routes';
import { authRouter } from './modules/auth/auth.routes';
import { holdsRouter } from './modules/holds/holds.routes';
import { integrationsRouter } from './modules/integrations/integrations.routes';
import { propertiesRouter } from './modules/properties/properties.routes';
import { itineraryRouter } from './modules/reservations/itinerary.routes';
import { reservationsRouter } from './modules/reservations/reservations.routes';
import { searchRouter } from './modules/search/search.routes';
import { webhooksRouter } from './modules/webhooks/webhooks.routes';
import { openApiSpec } from './docs/openapi';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '5mb' }));
  app.use(requestIdMiddleware);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'tripsphere-api' });
  });

  app.get('/ready', async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({ status: 'ready', database: 'connected' });
    } catch {
      res.status(503).json({ status: 'not_ready', database: 'disconnected' });
    }
  });

  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));
  app.get('/api-docs.json', (_req, res) => res.json(openApiSpec));

  const authLimiter = createRateLimiter({ windowMs: 60_000, max: 60, keyPrefix: 'auth' });
  const holdLimiter = createRateLimiter({ windowMs: 60_000, max: 30, keyPrefix: 'holds' });

  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/auth', authLimiter, authRouter);
  app.use('/api/v1/properties', propertiesRouter);
  app.use('/api/v1/search', searchRouter);
  app.use('/api/v1/holds', holdLimiter, holdsRouter);
  app.use('/api/v1/reservations', reservationsRouter);
  app.use('/api/v1/itinerary', itineraryRouter);
  app.use('/api/v1/webhooks', webhooksRouter);
  app.use('/api/v1/integrations', integrationsRouter);

  app.use(errorHandler);
  return app;
}
