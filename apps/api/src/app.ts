import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { prisma } from './lib/prisma';
import { errorHandler } from './middleware/errorHandler';
import { requestIdMiddleware } from './middleware/requestId';
import { authRouter } from './modules/auth/auth.routes';
import { holdsRouter } from './modules/holds/holds.routes';
import { integrationsRouter } from './modules/integrations/integrations.routes';
import { propertiesRouter } from './modules/properties/properties.routes';
import { reservationsRouter } from './modules/reservations/reservations.routes';
import { webhooksRouter } from './modules/webhooks/webhooks.routes';
import { openApiSpec } from './docs/openapi';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));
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

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/properties', propertiesRouter);
  app.use('/api/v1/holds', holdsRouter);
  app.use('/api/v1/reservations', reservationsRouter);
  app.use('/api/v1/webhooks', webhooksRouter);
  app.use('/api/v1/integrations', integrationsRouter);

  app.use(errorHandler);
  return app;
}
