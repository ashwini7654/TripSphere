# TripSphere Pricing & Search Service (FastAPI)

## Endpoints

- `GET /health` — Liveness probe
- `GET /ready` — Readiness probe (checks PostgreSQL connectivity when `DATABASE_URL` is set)
- `POST /api/v1/pricing/quote` — `Decimal`-precision nightly breakdown, seasonal rate plans, occupancy surcharge, length-of-stay/promo discounts, and taxes.
- `POST /api/v1/pricing/cancellation-fee` — Computes cancellation fee & refund based on `FLEXIBLE`, `MODERATE`, `STRICT`, or `NON_REFUNDABLE` policy.
- `POST /api/v1/search` — Availability filtering & explainable weighted ranking (`0.35` availability + `0.30` price + `0.25` rating + `0.10` amenities).
- `GET /api/v1/analytics/destinations` — Destination-level property counts, average nightly price, and available units.

## Running Tests & Benchmark

```bash
pytest -v
```
