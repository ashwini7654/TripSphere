import { HoldStatus } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { env } from '../../config/env';
import { AppError } from '../../middleware/errorHandler';
import { scheduleHoldExpiry } from '../../workers/queues';

export interface CreateHoldInput {
  userId: string;
  roomTypeId: string;
  checkInDate: string; // YYYY-MM-DD
  checkOutDate: string; // YYYY-MM-DD
  units: number;
  idempotencyKey: string;
}

function parseUtcDate(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000Z`);
}

function enumerateDates(start: Date, end: Date): Date[] {
  const dates: Date[] = [];
  const cursor = new Date(start.getTime());
  while (cursor < end) {
    dates.push(new Date(cursor.getTime()));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return dates;
}

export async function createInventoryHold(input: CreateHoldInput) {
  const checkIn = parseUtcDate(input.checkInDate);
  const checkOut = parseUtcDate(input.checkOutDate);
  if (checkOut <= checkIn) {
    throw new AppError(400, 'INVALID_DATE_RANGE', 'checkOutDate must be after checkInDate');
  }

  const stayDates = enumerateDates(checkIn, checkOut);
  if (stayDates.length > 90) {
    throw new AppError(400, 'MAX_STAY_EXCEEDED', 'Maximum stay length is 90 nights');
  }

  // Idempotency check
  const existing = await prisma.inventoryHold.findUnique({
    where: { idempotencyKey: input.idempotencyKey },
  });
  if (existing) {
    if (existing.userId !== input.userId) {
      throw new AppError(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency key belongs to another user');
    }
    return existing;
  }

  const expiresAt = new Date(Date.now() + env.HOLD_TTL_MINUTES * 60 * 1000);

  const hold = await prisma.$transaction(
    async (tx) => {
      // Lock all inventory rows for this roomType & date range in ascending date order (prevents deadlocks)
      const lockedRows = await tx.$queryRaw<
        Array<{ id: string; date: Date; total_units: number; held_units: number; booked_units: number }>
      >`
        SELECT id, date, total_units, held_units, booked_units
        FROM room_inventory
        WHERE room_type_id = ${input.roomTypeId}::uuid
          AND date >= ${checkIn}::date
          AND date < ${checkOut}::date
        ORDER BY date ASC
        FOR UPDATE
      `;

      if (lockedRows.length !== stayDates.length) {
        throw new AppError(
          409,
          'INVENTORY_NOT_CONFIGURED',
          'Inventory is not available for one or more selected dates'
        );
      }

      for (const row of lockedRows) {
        const available = row.total_units - row.held_units - row.booked_units;
        if (available < input.units) {
          throw new AppError(
            409,
            'INSUFFICIENT_INVENTORY',
            `Not enough rooms available on ${row.date.toISOString().slice(0, 10)}`
          );
        }
      }

      // Increment held_units atomically
      await tx.$executeRaw`
        UPDATE room_inventory
        SET held_units = held_units + ${input.units}, updated_at = NOW()
        WHERE room_type_id = ${input.roomTypeId}::uuid
          AND date >= ${checkIn}::date
          AND date < ${checkOut}::date
      `;

      return tx.inventoryHold.create({
        data: {
          userId: input.userId,
          roomTypeId: input.roomTypeId,
          checkInDate: checkIn,
          checkOutDate: checkOut,
          units: input.units,
          status: HoldStatus.ACTIVE,
          idempotencyKey: input.idempotencyKey,
          expiresAt,
        },
      });
    },
    { isolationLevel: 'ReadCommitted', timeout: 10000 }
  );

  await scheduleHoldExpiry(hold.id, env.HOLD_TTL_MINUTES * 60 * 1000);
  return hold;
}

export async function releaseInventoryHold(holdId: string, userId: string, isAdminOrSupport: boolean) {
  return prisma.$transaction(async (tx) => {
    const hold = await tx.inventoryHold.findUnique({ where: { id: holdId } });
    if (!hold) {
      throw new AppError(404, 'HOLD_NOT_FOUND', 'Inventory hold not found');
    }
    if (!isAdminOrSupport && hold.userId !== userId) {
      throw new AppError(403, 'FORBIDDEN', 'You do not own this inventory hold');
    }
    if (hold.status !== HoldStatus.ACTIVE) {
      return hold;
    }

    await tx.$queryRaw`
      SELECT id FROM room_inventory
      WHERE room_type_id = ${hold.roomTypeId}::uuid
        AND date >= ${hold.checkInDate}::date
        AND date < ${hold.checkOutDate}::date
      ORDER BY date ASC
      FOR UPDATE
    `;

    await tx.$executeRaw`
      UPDATE room_inventory
      SET held_units = GREATEST(0, held_units - ${hold.units}), updated_at = NOW()
      WHERE room_type_id = ${hold.roomTypeId}::uuid
        AND date >= ${hold.checkInDate}::date
        AND date < ${hold.checkOutDate}::date
    `;

    return tx.inventoryHold.update({
      where: { id: hold.id },
      data: { status: HoldStatus.RELEASED },
    });
  });
}

export async function expireHoldById(holdId: string): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const fresh = await tx.inventoryHold.findUnique({ where: { id: holdId } });
    if (!fresh || fresh.status !== HoldStatus.ACTIVE || fresh.expiresAt > new Date()) {
      return false;
    }

    await tx.$queryRaw`
      SELECT id FROM room_inventory
      WHERE room_type_id = ${fresh.roomTypeId}::uuid
        AND date >= ${fresh.checkInDate}::date
        AND date < ${fresh.checkOutDate}::date
      ORDER BY date ASC
      FOR UPDATE
    `;

    await tx.$executeRaw`
      UPDATE room_inventory
      SET held_units = GREATEST(0, held_units - ${fresh.units}), updated_at = NOW()
      WHERE room_type_id = ${fresh.roomTypeId}::uuid
        AND date >= ${fresh.checkInDate}::date
        AND date < ${fresh.checkOutDate}::date
    `;

    await tx.inventoryHold.update({
      where: { id: fresh.id },
      data: { status: HoldStatus.EXPIRED },
    });
    return true;
  });
}

export async function expireStaleHolds(): Promise<number> {
  const staleHolds = await prisma.inventoryHold.findMany({
    where: {
      status: HoldStatus.ACTIVE,
      expiresAt: { lte: new Date() },
    },
    take: 50,
  });

  let expiredCount = 0;
  for (const hold of staleHolds) {
    if (await expireHoldById(hold.id)) {
      expiredCount += 1;
    }
  }
  return expiredCount;
}
