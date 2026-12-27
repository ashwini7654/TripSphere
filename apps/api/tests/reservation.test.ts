import { describe, expect, it } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { signWebhookPayload } from '../src/modules/webhooks/webhooks.routes';

const app = createApp();

describe('TripSphere API Security, Validation & Contracts', () => {
  it('returns healthy status on /health with x-request-id header', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.headers['x-request-id']).toBeTruthy();
  });

  it('rejects unauthenticated requests to protected booking endpoints', async () => {
    const res = await request(app).post('/api/v1/holds').send({});
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('enforces RBAC: traveler cannot create a property', async () => {
    const travelerToken = jwt.sign(
      { sub: '00000000-0000-0000-0000-000000000001', email: 't@example.com', role: 'TRAVELER' },
      env.JWT_ACCESS_SECRET,
      { expiresIn: '5m' }
    );

    const res = await request(app)
      .post('/api/v1/properties')
      .set('Authorization', `Bearer ${travelerToken}`)
      .send({ name: 'Unauthorized Hotel' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('validates hold input and returns structured 400 without stack traces', async () => {
    const travelerToken = jwt.sign(
      { sub: '00000000-0000-0000-0000-000000000001', email: 't@example.com', role: 'TRAVELER' },
      env.JWT_ACCESS_SECRET,
      { expiresIn: '5m' }
    );

    const res = await request(app)
      .post('/api/v1/holds')
      .set('Authorization', `Bearer ${travelerToken}`)
      .send({ roomTypeId: 'not-a-uuid' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(res.body)).not.toContain('at ');
  });

  it('rejects payment webhook with invalid HMAC signature', async () => {
    const payload = {
      eventId: 'evt_test_001',
      eventType: 'payment.succeeded',
      reservationId: '00000000-0000-0000-0000-000000000010',
      userId: '00000000-0000-0000-0000-000000000001',
      providerRef: 'sbx_12345',
    };

    const res = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('x-webhook-signature', 'invalid_signature')
      .send(payload);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_WEBHOOK_SIGNATURE');
  });

  it('verifies HMAC signature generation is deterministic', () => {
    const raw = JSON.stringify({ hello: 'tripsphere' });
    const sig1 = signWebhookPayload(raw);
    const sig2 = signWebhookPayload(raw);
    expect(sig1).toBe(sig2);
    expect(sig1).toHaveLength(64);
  });

  it('serves OpenAPI JSON specification at /api-docs.json', async () => {
    const res = await request(app).get('/api-docs.json');
    expect(res.status).toBe(200);
    expect(res.body.openapi).toBe('3.0.3');
    expect(res.body.paths['/holds']).toBeDefined();
  });
});
