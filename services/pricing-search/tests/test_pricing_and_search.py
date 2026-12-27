from datetime import date
from decimal import Decimal
import time

from fastapi.testclient import TestClient

from app.main import app
from app.pricing import CancellationPolicy, PricingQuoteRequest, calculate_quote
from app.search import PropertyCandidate, RoomCandidate, compute_destination_analytics

client = TestClient(app)


def test_pricing_quote_with_seasonal_rate_and_extra_guest():
    resp = client.post(
        "/api/v1/pricing/quote",
        json={
            "base_price_cents": 20000,
            "check_in_date": "2026-06-01",
            "check_out_date": "2026-06-04",
            "units": 1,
            "guests_count": 3,
            "included_guests_per_unit": 2,
            "extra_guest_fee_cents": 2500,
            "tax_rate_percent": "12.0",
            "promo_discount_percent": "10.0",
            "rate_plans": [
                {
                    "name": "Peak Summer",
                    "start_date": "2026-06-02",
                    "end_date": "2026-06-03",
                    "price_multiplier": "1.25",
                    "discount_percent": "0",
                }
            ],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["nights"] == 3
    # Night 1: 20000, Night 2: 25000, Night 3: 25000 -> 70000
    assert data["room_subtotal_cents"] == 70000
    # 1 extra guest * 2500 * 3 nights = 7500
    assert data["occupancy_surcharge_cents"] == 7500
    # 10% of 77500 = 7750
    assert data["discount_amount_cents"] == 7750
    # 12% of 69750 = 8370
    assert data["tax_amount_cents"] == 8370
    assert data["total_amount_cents"] == 78120


def test_pricing_quote_rejects_invalid_dates():
    resp = client.post(
        "/api/v1/pricing/quote",
        json={
            "base_price_cents": 15000,
            "check_in_date": "2026-06-05",
            "check_out_date": "2026-06-05",
        },
    )
    assert resp.status_code == 422


def test_cancellation_policies():
    mod_full = client.post(
        "/api/v1/pricing/cancellation-fee",
        json={"total_amount_cents": 50000, "policy": "MODERATE", "hours_until_checkin": 144},
    )
    assert mod_full.status_code == 200
    assert mod_full.json()["refund_amount_cents"] == 50000
    assert mod_full.json()["fee_amount_cents"] == 0

    non_ref = client.post(
        "/api/v1/pricing/cancellation-fee",
        json={"total_amount_cents": 50000, "policy": CancellationPolicy.NON_REFUNDABLE.value, "hours_until_checkin": 200},
    )
    assert non_ref.status_code == 200
    assert non_ref.json()["refund_amount_cents"] == 0
    assert non_ref.json()["fee_amount_cents"] == 50000


def test_search_ranking_and_analytics():
    candidates = [
        {
            "property_id": "p1",
            "name": "Budget Stay",
            "city": "Goa",
            "country": "India",
            "star_rating": 4.0,
            "amenities": ["wifi", "pool"],
            "rooms": [
                {
                    "room_type_id": "r1",
                    "name": "Standard",
                    "max_guests": 2,
                    "base_price_cents": 10000,
                    "available_units": 5,
                    "total_units": 10,
                }
            ],
        },
        {
            "property_id": "p2",
            "name": "Luxury Horizon",
            "city": "Goa",
            "country": "India",
            "star_rating": 4.9,
            "amenities": ["wifi", "pool", "spa"],
            "rooms": [
                {
                    "room_type_id": "r2",
                    "name": "Ocean Suite",
                    "max_guests": 4,
                    "base_price_cents": 30000,
                    "available_units": 4,
                    "total_units": 4,
                }
            ],
        },
    ]

    resp = client.post(
        "/api/v1/search",
        json={
            "city": "Goa",
            "guests": 2,
            "units": 1,
            "required_amenities": ["wifi", "pool"],
            "candidates": candidates,
        },
    )
    assert resp.status_code == 200
    results = resp.json()
    assert len(results) == 2
    assert results[0]["score"]["total_score"] >= results[1]["score"]["total_score"]

    stats = compute_destination_analytics([PropertyCandidate(**c) for c in candidates])
    assert len(stats) == 1
    assert stats[0].city == "Goa"
    assert stats[0].property_count == 2
    assert stats[0].total_available_units == 9


def test_pricing_benchmark_1000_quotes():
    req = PricingQuoteRequest(
        base_price_cents=18500,
        check_in_date=date(2026, 7, 1),
        check_out_date=date(2026, 7, 8),
        units=2,
        guests_count=4,
        tax_rate_percent=Decimal("12.0"),
    )
    start = time.perf_counter()
    for _ in range(1000):
        calculate_quote(req)
    elapsed = time.perf_counter() - start
    assert elapsed < 1.5
