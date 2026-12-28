import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { HoldStatus, PaymentStatus, ReservationStatus } from '@prisma/client';
import { createApp } from '../src/app';
import { prisma } from '../src/lib/prisma';
import { createInventoryHold, expireStaleHolds } from '../src/modules/holds/holds.service';
import { createReservation, processSandboxPayment } from '../src/modules/reservations/reservations.service';
import { signWebhookPayload } from '../src/modules/webhooks/webhooks.routes';

const runDbTests = process.env.RUN_DB_TESTS === '1';
const describeDb = runDbTests ? describe : describe.skip;

function isoDate(daysFromToday: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
}

describeDb('PostgreSQL Concurrency, Consistency & Incident Regression Tests', () => {
  const app = createApp();
  let travelerId = '';
  let managerId = '';
  let propertyId = '';
  let roomTypeId = '';

  beforeAll(async () => {
    const traveler = await prisma.user.findUniqueOrThrow({
      where: { email: 'traveler@tripsphere.local' },
    });
    const manager = await prisma.user.findUniqueOrThrow({
      where: { email: 'manager@tripsphere.local' },
    });
    travelerId = traveler.id;
    managerId = manager.id;

    const property = await prisma.property.create({
      data: {
        managerId,
        name: 'Concurrency Test Hotel',
        slug: `concurrency-test-${Date.now()}`,
        description: 'Isolated test property for race & consistency verification',
        city: 'TestCity',
        country: 'TestLand',
        address: '1 Test Way',
        latitude: 0,
        longitude: 0,
        totalUnits: undefined as never,
      } as never,
    });
    propertyId = property.id;

    const roomType = await prisma.roomType.create({
      data: {
        propertyId,
        name: 'Last Available Room',
        description: 'Single unit room for race tests',
        maxGuests: 2,
        basePriceCents: 15000,
        totalUnits: 1,
      },
    });
    roomTypeId = roomType.id;

    const rows = Array.from({ length: 30 }, (_, i) => {
      const d = new Date();
      d.setUTCDate(d.getUTCDate() + i);
      return {
        roomTypeId,
        date: new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())),
        totalUnits: 1,
        heldUnits: 0,
        bookedUnits: 0,
      };
    });
    await prisma.roomInventory.createMany({ data: rows });
  });

  afterAll(async () => {
    if (propertyId) {
      await prisma.auditLog.deleteMany({ where: { entityId: propertyId } });
      await prisma.payment.deleteMany({ where: { reservation: { propertyId } } });
      await prisma.guest.deleteMany({ where: { reservation: { propertyId } } });
      await prisma.reservation.deleteMany({ where: { propertyId } });
      await prisma.inventoryHold.deleteMany({ where: { roomTypeId } });
      await prisma.property.delete({ where: { id: propertyId } });
    }
    await prisma.$disconnect();
  });

  it('prevents double-booking when two users concurrently hold the last room', async () => {
    const checkIn = isoDate(2);
    const checkOut = isoDate(4);

    const results = await Promise.allSettled([
      createInventoryHold({
        userId: travelerId,
        roomTypeId,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        units: 1,
        idempotencyKey: `race_1_${Date.now()}`,
      }),
      createInventoryHold({
        userId: managerId,
        roomTypeId,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        units: 1,
        idempotencyKey: `race_2_${Date.now()}`,
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    const winnerHold = (fulfilled[0] as PromiseFulfilledResult<{ id: string }>).value;
    await prisma.inventoryHold.update({
      where: { id: winnerHold.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });
    const expired = await expireStaleHolds();
    expect(expired).toBeGreaterThanOrEqual(1);
  });

  it('releases held_units on payment failure and never confirms the booking', async () => {
    const checkIn = isoDate(6);
    const checkOut = isoDate(8);

    const hold = await createInventoryHold({
      userId: travelerId,
      roomTypeId,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      units: 1,
      idempotencyKey: `fail_hold_${Date.now()}`,
    });

    const reservation = await createReservation({
      userId: travelerId,
      holdId: hold.id,
      guestsCount: 2,
      idempotencyKey: `fail_resv_${Date.now()}`,
      guests: [{ fullName: 'Test Guest', email: 'guest@example.com' }],
    });

    const failed = await processSandboxPayment(reservation.id, travelerId, 'FAILED');
    expect(failed.status).toBe(ReservationStatus.FAILED);
    expect(failed.payments[0].status).toBe(PaymentStatus.FAILED);

    const updatedHold = await prisma.inventoryHold.findUniqueOrThrow({ where: { id: hold.id } });
    expect(updatedHold.status).toBe(HoldStatus.RELEASED);

    const inv = await prisma.roomInventory.findFirstOrThrow({
      where: { roomTypeId, date: new Date(`${checkIn}T00:00:00.000Z`) },
    });
    expect(inv.heldUnits).toBe(0);
    expect(inv.bookedUnits).toBe(0);
  });

  it('deduplicates duplicate HMAC payment webhooks and enforces checkout-day boundary', async () => {
    const checkIn = isoDate(10);
    const checkOut = isoDate(12);

    const hold = await createInventoryHold({
      userId: travelerId,
      roomTypeId,
      checkInDate: checkIn,
      checkOutDate: checkOut,
      units: 1,
      idempotencyKey: `wh_hold_${Date.now()}`,
    });

    const reservation = await createReservation({
      userId: travelerId,
      holdId: hold.id,
      guestsCount: 2,
      idempotencyKey: `wh_resv_${Date.now()}`,
      guests: [{ fullName: 'Webhook Guest', email: 'wh@example.com' }],
    });

    const payload = {
      eventId: `evt_dup_${Date.now()}`,
      eventType: 'payment.succeeded',
      reservationId: reservation.id,
      userId: travelerId,
      providerRef: `sbx_${Date.now()}`,
    };
    const sig = signWebhookPayload(JSON.stringify(payload));

    const first = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('x-webhook-signature', sig)
      .send(payload);
    expect(first.status).toBe(200);
    expect(first.body.data.deduplicated).toBe(false);
    expect(first.body.data.reservationStatus).toBe('CONFIRMED');

    const second = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('x-webhook-signature', sig)
      .send(payload);
    expect(second.status).toBe(200);
    expect(second.body.data.deduplicated).toBe(true);

    // Overlapping date [11, 13) must fail
    await expect(
      createInventoryHold({
        userId: travelerId,
        roomTypeId,
        checkInDate: isoDate(11),
        checkOutDate: isoDate(13),
        units: 1,
        idempotencyKey: `overlap_${Date.now()}`,
      })
    ).rejects.toThrow();

    // Adjacent checkout boundary [12, 14) must succeed
    const adjacent = await createInventoryHold({
      userId: travelerId,
      roomTypeId,
      checkInDate: isoDate(12),
      checkOutDate: isoDate(14),
      units: 1,
      idempotencyKey: `adjacent_${Date.now()}`,
    });
    expect(adjacent.status).toBe(HoldStatus.ACTIVE);
  });
});
