from __future__ import annotations

import os
from datetime import date, timedelta
from typing import Optional

from fastapi import FastAPI, HTTPException, Query

try:
    import psycopg
except ImportError:  # pragma: no cover
    psycopg = None  # type: ignore[assignment]

from app.pricing import (
    CancellationFeeRequest,
    CancellationFeeResponse,
    PricingQuoteRequest,
    PricingQuoteResponse,
    calculate_cancellation_fee,
    calculate_quote,
)
from app.search import (
    DestinationStat,
    PropertyCandidate,
    RankedProperty,
    RoomCandidate,
    SearchRequest,
    compute_destination_analytics,
    rank_properties,
)

app = FastAPI(
    title="TripSphere Pricing & Search Service",
    version="1.0.0",
    description="Decimal-precision pricing engine, availability aggregation, ranking, and destination analytics.",
)


def _fetch_candidates_from_db(check_in: Optional[date], check_out: Optional[date]) -> list[PropertyCandidate]:
    db_url = os.getenv("DATABASE_URL")
    if not db_url or psycopg is None:
        return []

    start_d = check_in or date.today()
    end_d = check_out or (start_d + timedelta(days=1))

    query = """
        SELECT
            p.id::text, p.name, p.city, p.country, p.star_rating, p.amenities,
            rt.id::text, rt.name, rt.max_guests, rt.base_price_cents, rt.total_units,
            COALESCE(MIN(ri.total_units - ri.held_units - ri.booked_units), rt.total_units) AS available_units
        FROM properties p
        JOIN room_types rt ON rt.property_id = p.id
        LEFT JOIN room_inventory ri
            ON ri.room_type_id = rt.id
            AND ri.date >= %s
            AND ri.date < %s
        WHERE p.is_published = true
        GROUP BY p.id, rt.id
    """
    props: dict[str, PropertyCandidate] = {}
    with psycopg.connect(db_url, connect_timeout=3) as conn:
        with conn.cursor() as cur:
            cur.execute(query, (start_d, end_d))
            for row in cur.fetchall():
                (
                    prop_id, prop_name, city, country, star_rating, amenities,
                    rt_id, rt_name, max_guests, base_price_cents, total_units, available_units,
                ) = row
                if prop_id not in props:
                    props[prop_id] = PropertyCandidate(
                        property_id=prop_id,
                        name=prop_name,
                        city=city,
                        country=country,
                        star_rating=float(star_rating),
                        amenities=list(amenities or []),
                        rooms=[],
                    )
                props[prop_id].rooms.append(
                    RoomCandidate(
                        room_type_id=rt_id,
                        name=rt_name,
                        max_guests=int(max_guests),
                        base_price_cents=int(base_price_cents),
                        available_units=max(0, int(available_units)),
                        total_units=int(total_units),
                    )
                )
    return list(props.values())


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "pricing-search"}


@app.get("/ready")
def ready() -> dict[str, str]:
    db_url = os.getenv("DATABASE_URL")
    if not db_url or psycopg is None:
        return {"status": "ready", "mode": "stateless"}
    try:
        with psycopg.connect(db_url, connect_timeout=2) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1")
        return {"status": "ready", "database": "connected"}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"Database unavailable: {type(exc).__name__}")


@app.post("/api/v1/pricing/quote", response_model=PricingQuoteResponse)
def quote_price(req: PricingQuoteRequest) -> PricingQuoteResponse:
    return calculate_quote(req)


@app.post("/api/v1/pricing/cancellation-fee", response_model=CancellationFeeResponse)
def cancellation_fee(req: CancellationFeeRequest) -> CancellationFeeResponse:
    return calculate_cancellation_fee(req)


@app.post("/api/v1/search", response_model=list[RankedProperty])
def search_properties(req: SearchRequest) -> list[RankedProperty]:
    if not req.candidates:
        try:
            req.candidates = _fetch_candidates_from_db(req.check_in_date, req.check_out_date)
        except Exception:
            req.candidates = []
    return rank_properties(req)


@app.get("/api/v1/analytics/destinations", response_model=list[DestinationStat])
def destination_analytics(
    check_in: Optional[date] = Query(default=None),
    check_out: Optional[date] = Query(default=None),
) -> list[DestinationStat]:
    try:
        candidates = _fetch_candidates_from_db(check_in, check_out)
    except Exception:
        candidates = []
    return compute_destination_analytics(candidates)
