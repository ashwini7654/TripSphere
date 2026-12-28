import crypto from 'crypto';
import {
  HoldStatus,
  PaymentStatus,
  RefundStatus,
  ReservationStatus,
  UserRole,
} from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { AppError } from '../../middleware/errorHandler';
import { enqueueBookingEmail } from '../../workers/queues';
import { getCancellationFee, getPricingQuote } from '../pricing/pricing.client';

export interface CreateReservationInput {
  userId: string;
  holdId: string;
  guestsCount: number;
  idempotencyKey: string;
  guests: Array<{
    fullName: string;
    email: string;
    phone?: string;
    isPrimary?: boolean;
  }>;
}

function generateBookingCode(): string {
  return `TS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export async function createReservation(input: CreateReservationInput) {
  const existing = await prisma.reservation.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
    include: { guests: true, payments: true },
  });
  if (existing) {
    if (existing.userId !== input.userId) {
      throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key belongs to another user');
    }
    return existing;
  }

  const hold = await prisma.inventoryHold.findUnique({
    where: { id: input.holdId },
    include: {
      roomType: {
        include: {
          property: true,
          ratePlans: true,
        },
      },
    },
  });

  if (!hold) {
    throw new AppError(404, 'HOLD_NOT_FOUND', 'Inventory hold not found');
  }
  if (hold.userId !== input.userId) {
    throw new AppError(403, 'FORBIDDEN', 'You do not own this inventory hold');
  }
  if (hold.status !== HoldStatus.ACTIVE || hold.expiresAt <= new Date()) {
    throw new AppError(409, 'HOLD_EXPIRED', 'Inventory hold is no longer active');
  }

  const maxAllowedGuests = hold.roomType.maxGuests * hold.units;
  if (input.guestsCount > maxAllowedGuests) {
    throw new AppError(400, 'GUEST_CAPACITY_EXCEEDED', `Maximum guests allowed: ${maxAllowedGuests}`);
  }

  const quote = await getPricingQuote({
    basePriceCents: hold.roomType.basePriceCents,
    checkInDate: hold.checkInDate.toISOString().slice(0, 10),
    checkOutDate: hold.checkOutDate.toISOString().slice(0, 10),
    units: hold.units,
    guestsCount: input.guestsCount,
    includedGuestsPerUnit: hold.roomType.maxGuests,
    currency: hold.roomType.currency,
    ratePlans: hold.roomType.ratePlans.map((rp) => ({
      name: rp.name,
      startDate: rp.startDate.toISOString().slice(0, 10),
      endDate: rp.endDate.toISOString().slice(0, 10),
      priceMultiplier: rp.priceMultiplier,
      discountPercent: rp.discountPercent,
    })),
  });

  return prisma.$transaction(async (tx) => {
    const reservation = await tx.reservation.create({
      data: {
        bookingCode: generateBookingCode(),
        userId: input.userId,
        propertyId: hold.roomType.propertyId,
        roomTypeId: hold.roomTypeId,
        holdId: hold.id,
        checkInDate: hold.checkInDate,
        checkOutDate: hold.checkOutDate,
        units: hold.units,
        guestsCount: input.guestsCount,
        status: ReservationStatus.PENDING_PAYMENT,
        totalAmountCents: quote.totalAmountCents,
        taxAmountCents: quote.taxAmountCents,
        discountAmountCents: quote.discountAmountCents,
        currency: quote.currency,
        cancellationPolicySnapshot: hold.roomType.property.cancellationPolicy,
        idempotencyKey: input.idempotencyKey,
        guests: {
          create: input.guests.map((g, idx) => ({
            fullName: g.fullName,
            email: g.email,
            phone: g.phone,
            isPrimary: g.isPrimary ?? idx === 0,
          })),
        },
        payments: {
          create: {
            amountCents: quote.totalAmountCents,
            currency: quote.currency,
            status: PaymentStatus.INITIATED,
            idempotencyKey: `pay_${input.idempotencyKey}`,
          },
        },
      },
      include: { guests: true, payments: true },
    });

    await tx.auditLog.create({
      data: {
        actorUserId: input.userId,
        entityType: 'RESERVATION',
        entityId: reservation.id,
        action: 'RESERVATION_CREATED_PENDING_PAYMENT',
        metadata: { bookingCode: reservation.bookingCode, totalAmountCents: reservation.totalAmountCents },
      },
    });

    return reservation;
  });
}

export async function processSandboxPayment(
  reservationId: string,
  actorUserId: string,
  outcome: 'SUCCEEDED' | 'FAILED',
  providerRef?: string
) {
  return prisma.$transaction(async (tx) => {
    const reservation = await tx.reservation.findUnique({
      where: { id: reservationId },
      include: { hold: true, payments: { orderBy: { createdAt: 'desc' }, take: 1 } },
    });

    if (!reservation) {
      throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
    }
    if (reservation.userId !== actorUserId) {
      throw new AppError(403, 'FORBIDDEN', 'You do not own this reservation');
    }
    if (reservation.status === ReservationStatus.CONFIRMED && outcome === 'SUCCEEDED') {
      return reservation;
    }
    if (reservation.status !== ReservationStatus.PENDING_PAYMENT) {
      throw new AppError(409, 'INVALID_RESERVATION_STATE', `Cannot process payment in state ${reservation.status}`);
    }

    const payment = reservation.payments[0];
    if (!payment) {
      throw new AppError(500, 'PAYMENT_RECORD_MISSING', 'Payment record missing');
    }

    // Lock inventory rows in ascending date order
    await tx.$queryRaw`
      SELECT id FROM room_inventory
      WHERE room_type_id = ${reservation.roomTypeId}::uuid
        AND date >= ${reservation.checkInDate}::date
        AND date < ${reservation.checkOutDate}::date
      ORDER BY date ASC
      FOR UPDATE
    `;

    if (outcome === 'SUCCEEDED') {
      if (!reservation.hold || reservation.hold.status !== HoldStatus.ACTIVE || reservation.hold.expiresAt <= new Date()) {
        throw new AppError(409, 'HOLD_EXPIRED', 'Inventory hold expired before payment completion');
      }

      // Move held_units -> booked_units atomically
      await tx.$executeRaw`
        UPDATE room_inventory
        SET held_units = GREATEST(0, held_units - ${reservation.units}),
            booked_units = booked_units + ${reservation.units},
            updated_at = NOW()
        WHERE room_type_id = ${reservation.roomTypeId}::uuid
          AND date >= ${reservation.checkInDate}::date
          AND date < ${reservation.checkOutDate}::date
      `;

      await tx.inventoryHold.update({
        where: { id: reservation.hold.id },
        data: { status: HoldStatus.CONVERTED },
      });

      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.SUCCEEDED,
          providerRef: providerRef ?? `sbx_${crypto.randomBytes(6).toString('hex')}`,
        },
      });

      const confirmed = await tx.reservation.update({
        where: { id: reservation.id },
        data: { status: ReservationStatus.CONFIRMED, confirmedAt: new Date() },
        include: { guests: true, payments: true },
      });

      await tx.auditLog.create({
        data: {
          actorUserId,
          entityType: 'RESERVATION',
          entityId: reservation.id,
          action: 'RESERVATION_CONFIRMED',
        },
      });

      const primaryGuest = confirmed.guests[0];
      if (primaryGuest) {
        enqueueBookingEmail({
          userId: confirmed.userId,
          reservationId: confirmed.id,
          type: 'BOOKING_CONFIRMED',
          recipient: primaryGuest.email,
          subject: `TripSphere Booking Confirmed (${confirmed.bookingCode})`,
          body: `Your reservation ${confirmed.bookingCode} is confirmed for ${confirmed.checkInDate.toISOString().slice(0, 10)} to ${confirmed.checkOutDate.toISOString().slice(0, 10)}. Total: ${(confirmed.totalAmountCents / 100).toFixed(2)} ${confirmed.currency}.`,
        }).catch(() => undefined);
      }

      return confirmed;
    }

    // Payment FAILED -> release held_units and mark reservation FAILED (never leave confirmed!)
    if (reservation.hold && reservation.hold.status === HoldStatus.ACTIVE) {
      await tx.$executeRaw`
        UPDATE room_inventory
        SET held_units = GREATEST(0, held_units - ${reservation.units}),
            updated_at = NOW()
        WHERE room_type_id = ${reservation.roomTypeId}::uuid
          AND date >= ${reservation.checkInDate}::date
          AND date < ${reservation.checkOutDate}::date
      `;
      await tx.inventoryHold.update({
        where: { id: reservation.hold.id },
        data: { status: HoldStatus.RELEASED },
      });
    }

    await tx.payment.update({
      where: { id: payment.id },
      data: {
        status: PaymentStatus.FAILED,
        failureReason: 'Sandbox payment declined',
        providerRef: providerRef ?? `sbx_fail_${crypto.randomBytes(4).toString('hex')}`,
      },
    });

    const failed = await tx.reservation.update({
      where: { id: reservation.id },
      data: { status: ReservationStatus.FAILED },
      include: { guests: true, payments: true },
    });

    await tx.auditLog.create({
      data: {
        actorUserId,
        entityType: 'RESERVATION',
        entityId: reservation.id,
        action: 'RESERVATION_PAYMENT_FAILED',
      },
    });

    return failed;
  });
}

export async function cancelReservation(
  reservationId: string,
  actorUserId: string,
  actorRole: UserRole,
  reason: string
) {
  const existing = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: { payments: { where: { status: PaymentStatus.SUCCEEDED }, take: 1 }, hold: true },
  });

  if (!existing) {
    throw new AppError(404, 'RESERVATION_NOT_FOUND', 'Reservation not found');
  }

  const isPrivileged = actorRole === UserRole.ADMIN || actorRole === UserRole.SUPPORT_AGENT;
  if (!isPrivileged && existing.userId !== actorUserId) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot cancel this reservation');
  }

  if (existing.status === ReservationStatus.CANCELLED || existing.status === ReservationStatus.REFUNDED) {
    return existing;
  }

  if (existing.status !== ReservationStatus.CONFIRMED && existing.status !== ReservationStatus.PENDING_PAYMENT) {
    throw new AppError(409, 'CANNOT_CANCEL', `Reservation in state ${existing.status} cannot be cancelled`);
  }

  const hoursUntilCheckin = (existing.checkInDate.getTime() - Date.now()) / 3600000;
  const { feeAmountCents, refundAmountCents } =
    existing.status === ReservationStatus.CONFIRMED
      ? await getCancellationFee(existing.totalAmountCents, existing.cancellationPolicySnapshot, hoursUntilCheckin)
      : { feeAmountCents: 0, refundAmountCents: 0 };

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM room_inventory
      WHERE room_type_id = ${existing.roomTypeId}::uuid
        AND date >= ${existing.checkInDate}::date
        AND date < ${existing.checkOutDate}::date
      ORDER BY date ASC
      FOR UPDATE
    `;

    if (existing.status === ReservationStatus.CONFIRMED) {
      await tx.$executeRaw`
        UPDATE room_inventory
        SET booked_units = GREATEST(0, booked_units - ${existing.units}), updated_at = NOW()
        WHERE room_type_id = ${existing.roomTypeId}::uuid
          AND date >= ${existing.checkInDate}::date
          AND date < ${existing.checkOutDate}::date
      `;
    } else if (existing.hold && existing.hold.status === HoldStatus.ACTIVE) {
      await tx.$executeRaw`
        UPDATE room_inventory
        SET held_units = GREATEST(0, held_units - ${existing.units}), updated_at = NOW()
        WHERE room_type_id = ${existing.roomTypeId}::uuid
          AND date >= ${existing.checkInDate}::date
          AND date < ${existing.checkOutDate}::date
      `;
      await tx.inventoryHold.update({
        where: { id: existing.hold.id },
        data: { status: HoldStatus.RELEASED },
      });
    }

    const cancellation = await tx.cancellation.create({
      data: {
        reservationId: existing.id,
        requestedByUserId: actorUserId,
        reason,
        feeAmountCents,
        refundAmountCents,
      },
    });

    const succeededPayment = existing.payments[0];
    if (succeededPayment && refundAmountCents > 0) {
      await tx.refund.create({
        data: {
          cancellationId: cancellation.id,
          paymentId: succeededPayment.id,
          amountCents: refundAmountCents,
          currency: existing.currency,
          status: RefundStatus.SUCCEEDED,
          providerRef: `ref_${crypto.randomBytes(6).toString('hex')}`,
        },
      });
      await tx.payment.update({
        where: { id: succeededPayment.id },
        data: { status: PaymentStatus.REFUNDED },
      });
    }

    const nextStatus =
      succeededPayment && refundAmountCents > 0 ? ReservationStatus.REFUNDED : ReservationStatus.CANCELLED;

    const updated = await tx.reservation.update({
      where: { id: existing.id },
      data: { status: nextStatus, cancelledAt: new Date() },
      include: { guests: true, cancellation: { include: { refund: true } }, payments: true },
    });

    await tx.auditLog.create({
      data: {
        actorUserId,
        entityType: 'RESERVATION',
        entityId: existing.id,
        action: 'RESERVATION_CANCELLED',
        metadata: { feeAmountCents, refundAmountCents, nextStatus },
      },
    });

    const primaryGuest = updated.guests[0];
    if (primaryGuest) {
      enqueueBookingEmail({
        userId: updated.userId,
        reservationId: updated.id,
        type: 'BOOKING_CANCELLED',
        recipient: primaryGuest.email,
        subject: `TripSphere Booking ${nextStatus} (${updated.bookingCode})`,
        body: `Your reservation ${updated.bookingCode} has been ${nextStatus}. Refund: ${(refundAmountCents / 100).toFixed(2)} ${updated.currency}.`,
      }).catch(() => undefined);
    }

    return updated;
  });
}
