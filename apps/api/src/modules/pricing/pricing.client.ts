import { CancellationPolicyType } from '@prisma/client';
import { env } from '../../config/env';
import { logger } from '../../lib/logger';

export interface QuoteInput {
  basePriceCents: number;
  checkInDate: string;
  checkOutDate: string;
  units: number;
  guestsCount: number;
  includedGuestsPerUnit: number;
  ratePlans: Array<{
    name: string;
    startDate: string;
    endDate: string;
    priceMultiplier: number;
    discountPercent: number;
  }>;
  currency?: string;
}

export interface QuoteResult {
  nights: number;
  roomSubtotalCents: number;
  occupancySurchargeCents: number;
  discountAmountCents: number;
  taxAmountCents: number;
  totalAmountCents: number;
  currency: string;
}

export async function getPricingQuote(input: QuoteInput): Promise<QuoteResult> {
  try {
    const res = await fetch(`${env.PRICING_SEARCH_URL}/api/v1/pricing/quote`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        base_price_cents: input.basePriceCents,
        check_in_date: input.checkInDate,
        check_out_date: input.checkOutDate,
        units: input.units,
        guests_count: input.guestsCount,
        included_guests_per_unit: input.includedGuestsPerUnit,
        currency: input.currency ?? 'USD',
        rate_plans: input.ratePlans.map((rp) => ({
          name: rp.name,
          start_date: rp.startDate,
          end_date: rp.endDate,
          price_multiplier: rp.priceMultiplier,
          discount_percent: rp.discountPercent,
        })),
      }),
      signal: AbortSignal.timeout(2500),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        nights: number;
        room_subtotal_cents: number;
        occupancy_surcharge_cents: number;
        discount_amount_cents: number;
        tax_amount_cents: number;
        total_amount_cents: number;
        currency: string;
      };
      return {
        nights: data.nights,
        roomSubtotalCents: data.room_subtotal_cents,
        occupancySurchargeCents: data.occupancy_surcharge_cents,
        discountAmountCents: data.discount_amount_cents,
        taxAmountCents: data.tax_amount_cents,
        totalAmountCents: data.total_amount_cents,
        currency: data.currency,
      };
    }
  } catch (err) {
    logger.warn({ err }, 'Pricing service unreachable; using deterministic fallback');
  }

  // Deterministic fallback when pricing-search container is offline
  const start = new Date(`${input.checkInDate}T00:00:00.000Z`);
  const end = new Date(`${input.checkOutDate}T00:00:00.000Z`);
  const nights = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000));
  const roomSubtotalCents = input.basePriceCents * input.units * nights;
  const extraGuests = Math.max(0, input.guestsCount - input.includedGuestsPerUnit * input.units);
  const occupancySurchargeCents = extraGuests * 2500 * nights;
  const discountAmountCents = nights >= 7 ? Math.round((roomSubtotalCents + occupancySurchargeCents) * 0.05) : 0;
  const taxable = roomSubtotalCents + occupancySurchargeCents - discountAmountCents;
  const taxAmountCents = Math.round(taxable * 0.12);
  return {
    nights,
    roomSubtotalCents,
    occupancySurchargeCents,
    discountAmountCents,
    taxAmountCents,
    totalAmountCents: taxable + taxAmountCents,
    currency: input.currency ?? 'USD',
  };
}

export async function getCancellationFee(
  totalAmountCents: number,
  policy: CancellationPolicyType,
  hoursUntilCheckin: number
): Promise<{ feeAmountCents: number; refundAmountCents: number }> {
  try {
    const res = await fetch(`${env.PRICING_SEARCH_URL}/api/v1/pricing/cancellation-fee`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        total_amount_cents: totalAmountCents,
        policy,
        hours_until_checkin: hoursUntilCheckin,
      }),
      signal: AbortSignal.timeout(2500),
    });

    if (res.ok) {
      const data = (await res.json()) as { fee_amount_cents: number; refund_amount_cents: number };
      return { feeAmountCents: data.fee_amount_cents, refundAmountCents: data.refund_amount_cents };
    }
  } catch {
    // Fallback below
  }

  let refundPct = 0;
  if (policy === 'FLEXIBLE') refundPct = hoursUntilCheckin >= 24 ? 100 : hoursUntilCheckin >= 0 ? 50 : 0;
  else if (policy === 'MODERATE') refundPct = hoursUntilCheckin >= 120 ? 100 : hoursUntilCheckin >= 24 ? 50 : 0;
  else if (policy === 'STRICT') refundPct = hoursUntilCheckin >= 168 ? 50 : 0;

  const refundAmountCents = Math.round((totalAmountCents * refundPct) / 100);
  return { feeAmountCents: totalAmountCents - refundAmountCents, refundAmountCents };
}
