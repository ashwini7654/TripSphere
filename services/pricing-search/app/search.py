from __future__ import annotations

from datetime import date
from typing import Optional
from pydantic import BaseModel, Field


class RoomCandidate(BaseModel):
    room_type_id: str
    name: str
    max_guests: int
    base_price_cents: int
    available_units: int
    total_units: int


class PropertyCandidate(BaseModel):
    property_id: str
    name: str
    city: str
    country: str
    star_rating: float = Field(ge=0, le=5)
    amenities: list[str] = Field(default_factory=list)
    rooms: list[RoomCandidate] = Field(default_factory=list)


class SearchRequest(BaseModel):
    city: Optional[str] = None
    check_in_date: Optional[date] = None
    check_out_date: Optional[date] = None
    guests: int = Field(default=1, ge=1)
    units: int = Field(default=1, ge=1)
    max_price_cents: Optional[int] = Field(default=None, gt=0)
    required_amenities: list[str] = Field(default_factory=list)
    min_star_rating: float = Field(default=0.0, ge=0, le=5)
    candidates: list[PropertyCandidate] = Field(default_factory=list)


class ScoreBreakdown(BaseModel):
    availability_score: float
    price_score: float
    rating_score: float
    amenity_score: float
    total_score: float


class RankedProperty(BaseModel):
    property_id: str
    name: str
    city: str
    country: str
    star_rating: float
    min_nightly_price_cents: int
    available_rooms: list[RoomCandidate]
    score: ScoreBreakdown


class DestinationStat(BaseModel):
    city: str
    country: str
    property_count: int
    avg_nightly_price_cents: int
    avg_star_rating: float
    total_available_units: int


def rank_properties(req: SearchRequest) -> list[RankedProperty]:
    """
    Documented ranking model (weights sum to 1.0):
      - 0.35 * availability_score: ratio of available units to total units across matching rooms
      - 0.30 * price_score: normalized inverse price competitiveness against peer set
      - 0.25 * rating_score: star_rating / 5.0
      - 0.10 * amenity_score: fraction of requested amenities present
    """
    filtered: list[tuple[PropertyCandidate, list[RoomCandidate], int]] = []
    req_amenities = {a.lower() for a in req.required_amenities}

    for prop in req.candidates:
        if req.city and req.city.lower() not in prop.city.lower() and req.city.lower() not in prop.country.lower():
            continue
        if prop.star_rating < req.min_star_rating:
            continue
        prop_amenities = {a.lower() for a in prop.amenities}
        if req_amenities and not req_amenities.issubset(prop_amenities):
            continue

        matching_rooms = [
            r
            for r in prop.rooms
            if r.available_units >= req.units
            and r.max_guests * req.units >= req.guests
            and (req.max_price_cents is None or r.base_price_cents <= req.max_price_cents)
        ]
        if not matching_rooms:
            continue

        min_price = min(r.base_price_cents for r in matching_rooms)
        filtered.append((prop, matching_rooms, min_price))

    if not filtered:
        return []

    max_peer_price = max(p[2] for p in filtered)
    min_peer_price = min(p[2] for p in filtered)
    price_span = max(1, max_peer_price - min_peer_price)

    ranked: list[RankedProperty] = []
    for prop, matching_rooms, min_price in filtered:
        total_avail = sum(r.available_units for r in matching_rooms)
        total_cap = max(1, sum(r.total_units for r in matching_rooms))
        availability_score = round(min(1.0, total_avail / total_cap), 4)

        if max_peer_price == min_peer_price:
            price_score = 1.0
        else:
            price_score = round(1.0 - ((min_price - min_peer_price) / price_span), 4)

        rating_score = round(prop.star_rating / 5.0, 4)

        if not req_amenities:
            amenity_score = 1.0
        else:
            prop_amenities = {a.lower() for a in prop.amenities}
            amenity_score = round(len(req_amenities & prop_amenities) / len(req_amenities), 4)

        total_score = round(
            0.35 * availability_score + 0.30 * price_score + 0.25 * rating_score + 0.10 * amenity_score,
            4,
        )

        ranked.append(
            RankedProperty(
                property_id=prop.property_id,
                name=prop.name,
                city=prop.city,
                country=prop.country,
                star_rating=prop.star_rating,
                min_nightly_price_cents=min_price,
                available_rooms=matching_rooms,
                score=ScoreBreakdown(
                    availability_score=availability_score,
                    price_score=price_score,
                    rating_score=rating_score,
                    amenity_score=amenity_score,
                    total_score=total_score,
                ),
            )
        )

    ranked.sort(key=lambda item: item.score.total_score, reverse=True)
    return ranked


def compute_destination_analytics(candidates: list[PropertyCandidate]) -> list[DestinationStat]:
    buckets: dict[tuple[str, str], list[PropertyCandidate]] = {}
    for prop in candidates:
        buckets.setdefault((prop.city, prop.country), []).append(prop)

    stats: list[DestinationStat] = []
    for (city, country), props in buckets.items():
        all_prices = [r.base_price_cents for p in props for r in p.rooms]
        avg_price = int(sum(all_prices) / len(all_prices)) if all_prices else 0
        avg_rating = round(sum(p.star_rating for p in props) / len(props), 2)
        total_avail = sum(r.available_units for p in props for r in p.rooms)
        stats.append(
            DestinationStat(
                city=city,
                country=country,
                property_count=len(props),
                avg_nightly_price_cents=avg_price,
                avg_star_rating=avg_rating,
                total_available_units=total_avail,
            )
        )

    stats.sort(key=lambda s: s.property_count, reverse=True)
    return stats
