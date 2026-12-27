from __future__ import annotations

from datetime import date, timedelta
from decimal import Decimal, ROUND_HALF_UP
from enum import Enum
from typing import Optional
from pydantic import BaseModel, Field, model_validator


def to_cents(amount: Decimal) -> int:
    return int((amount * Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def from_cents(cents: int) -> Decimal:
    return (Decimal(cents) / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


class CancellationPolicy(str, Enum):
    FLEXIBLE = "FLEXIBLE"
    MODERATE = "MODERATE"
    STRICT = "STRICT"
    NON_REFUNDABLE = "NON_REFUNDABLE"


class RatePlanRule(BaseModel):
    name: str
    start_date: date
    end_date: date
    price_multiplier: Decimal = Field(default=Decimal("1.0"), gt=Decimal("0"))
    discount_percent: Decimal = Field(default=Decimal("0"), ge=Decimal("0"), le=Decimal("90"))


class PricingQuoteRequest(BaseModel):
    base_price_cents: int = Field(gt=0)
    check_in_date: date
    check_out_date: date
    units: int = Field(default=1, ge=1, le=20)
    guests_count: int = Field(default=2, ge=1, le=50)
    included_guests_per_unit: int = Field(default=2, ge=1, le=10)
    extra_guest_fee_cents: int = Field(default=2500, ge=0)
    tax_rate_percent: Decimal = Field(default=Decimal("12.0"), ge=Decimal("0"), le=Decimal("50"))
    promo_discount_percent: Decimal = Field(default=Decimal("0"), ge=Decimal("0"), le=Decimal("50"))
    rate_plans: list[RatePlanRule] = Field(default_factory=list)
    currency: str = Field(default="USD", min_length=3, max_length=3)

    @model_validator(mode="after")
    def validate_dates(self) -> "PricingQuoteRequest":
        if self.check_out_date <= self.check_in_date:
            raise ValueError("check_out_date must be after check_in_date")
        if (self.check_out_date - self.check_in_date).days > 90:
            raise ValueError("Maximum stay length is 90 nights")
        return self


class NightlyBreakdown(BaseModel):
    date: date
    rate_cents: int
    applied_plan: Optional[str] = None


class PricingQuoteResponse(BaseModel):
    nights: int
    currency: str
    nightly_breakdown: list[NightlyBreakdown]
    room_subtotal_cents: int
    occupancy_surcharge_cents: int
    discount_amount_cents: int
    tax_amount_cents: int
    total_amount_cents: int


class CancellationFeeRequest(BaseModel):
    total_amount_cents: int = Field(ge=0)
    policy: CancellationPolicy
    hours_until_checkin: float = Field(ge=-240, le=8760)


class CancellationFeeResponse(BaseModel):
    policy: CancellationPolicy
    fee_amount_cents: int
    refund_amount_cents: int
    refund_percent: Decimal


def calculate_quote(req: PricingQuoteRequest) -> PricingQuoteResponse:
    nights = (req.check_out_date - req.check_in_date).days
    base_rate = Decimal(req.base_price_cents)
    nightly_breakdown: list[NightlyBreakdown] = []
    room_subtotal = Decimal("0")

    for offset in range(nights):
        stay_date = req.check_in_date + timedelta(days=offset)
        matching_plan: Optional[RatePlanRule] = None
        for plan in req.rate_plans:
            if plan.start_date <= stay_date <= plan.end_date:
                matching_plan = plan
                break

        multiplier = matching_plan.price_multiplier if matching_plan else Decimal("1.0")
        plan_discount = matching_plan.discount_percent if matching_plan else Decimal("0")

        nightly_unit = (base_rate * multiplier * (Decimal("100") - plan_discount) / Decimal("100")).quantize(
            Decimal("1"), rounding=ROUND_HALF_UP
        )
        nightly_total = nightly_unit * Decimal(req.units)
        room_subtotal += nightly_total
        nightly_breakdown.append(
            NightlyBreakdown(
                date=stay_date,
                rate_cents=int(nightly_total),
                applied_plan=matching_plan.name if matching_plan else None,
            )
        )

    included_capacity = req.included_guests_per_unit * req.units
    extra_guests = max(0, req.guests_count - included_capacity)
    occupancy_surcharge = Decimal(extra_guests * req.extra_guest_fee_cents * nights)

    gross_before_discount = room_subtotal + occupancy_surcharge

    # Length-of-stay automatic discount: 5% for 7+ nights, stacked with promo up to 50%
    los_discount = Decimal("5") if nights >= 7 else Decimal("0")
    effective_discount_pct = min(Decimal("50"), req.promo_discount_percent + los_discount)
    discount_amount = (gross_before_discount * effective_discount_pct / Decimal("100")).quantize(
        Decimal("1"), rounding=ROUND_HALF_UP
    )

    taxable_amount = max(Decimal("0"), gross_before_discount - discount_amount)
    tax_amount = (taxable_amount * req.tax_rate_percent / Decimal("100")).quantize(
        Decimal("1"), rounding=ROUND_HALF_UP
    )
    total_amount = taxable_amount + tax_amount

    return PricingQuoteResponse(
        nights=nights,
        currency=req.currency.upper(),
        nightly_breakdown=nightly_breakdown,
        room_subtotal_cents=int(room_subtotal),
        occupancy_surcharge_cents=int(occupancy_surcharge),
        discount_amount_cents=int(discount_amount),
        tax_amount_cents=int(tax_amount),
        total_amount_cents=int(total_amount),
    )


def calculate_cancellation_fee(req: CancellationFeeRequest) -> CancellationFeeResponse:
    total = Decimal(req.total_amount_cents)
    hours = req.hours_until_checkin

    if req.policy == CancellationPolicy.FLEXIBLE:
        refund_pct = Decimal("100") if hours >= 24 else Decimal("50") if hours >= 0 else Decimal("0")
    elif req.policy == CancellationPolicy.MODERATE:
        refund_pct = Decimal("100") if hours >= 120 else Decimal("50") if hours >= 24 else Decimal("0")
    elif req.policy == CancellationPolicy.STRICT:
        refund_pct = Decimal("50") if hours >= 168 else Decimal("0")
    else:  # NON_REFUNDABLE
        refund_pct = Decimal("0")

    refund_amount = (total * refund_pct / Decimal("100")).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    fee_amount = total - refund_amount

    return CancellationFeeResponse(
        policy=req.policy,
        fee_amount_cents=int(fee_amount),
        refund_amount_cents=int(refund_amount),
        refund_percent=refund_pct,
    )
