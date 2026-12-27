# TripSphere Architecture & Data Flow

## System Architecture

```mermaid
flowchart LR
    Web["Next.js App Router (apps/web :3000)"] -->|"REST + JWT"| API["Express Booking API (apps/api :4000)"]
    API -->|"Transactional SQL (FOR UPDATE)"| PG["PostgreSQL 16 (System of Record)"]
    API -->|"Pricing & Ranking HTTP"| Py["FastAPI Pricing & Search (services/pricing-search :8000)"]
    Py -->|"Read Queries"| PG
    API -->|"Cache / BullMQ"| Redis["Redis 7 (:6379)"]
    API -->|"SMTP Sandbox"| Mail["Mailpit (:1025)"]
```

## Reservation State Machine

```mermaid
stateDiagram-v2
    [*] --> ACTIVE_HOLD: POST /holds (locks room_inventory)
    ACTIVE_HOLD --> EXPIRED: TTL elapsed (Hold Sweeper releases held_units)
    ACTIVE_HOLD --> RELEASED: Manual release / Payment failed
    ACTIVE_HOLD --> PENDING_PAYMENT: POST /reservations
    PENDING_PAYMENT --> CONFIRMED: Payment SUCCEEDED (held_units -> booked_units)
    PENDING_PAYMENT --> FAILED: Payment FAILED (releases held_units)
    CONFIRMED --> CANCELLED: Cancel with 0 refund (releases booked_units)
    CONFIRMED --> REFUNDED: Cancel with refund > 0 (releases booked_units)
```
