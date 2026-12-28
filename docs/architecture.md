# TripSphere Architecture, ER Diagram & Data Flow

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

## Database ER Diagram

```mermaid
erDiagram
    users ||--o{ refresh_tokens : has
    users ||--o{ properties : manages
    users ||--o{ inventory_holds : creates
    users ||--o{ reservations : books
    properties ||--o{ room_types : contains
    room_types ||--o{ rate_plans : defines
    room_types ||--o{ room_inventory : tracks
    room_types ||--o{ inventory_holds : locks
    inventory_holds ||--o| reservations : converts_to
    reservations ||--o{ guests : includes
    reservations ||--o{ payments : has
    reservations ||--o| cancellations : may_have
    cancellations ||--o| refunds : triggers
    reservations ||--o{ notifications : dispatches
```

## Reservation State Machine

```mermaid
stateDiagram-v2
    [*] --> ACTIVE_HOLD: POST /holds (locks room_inventory)
    ACTIVE_HOLD --> EXPIRED: TTL elapsed (BullMQ / Sweeper releases held_units)
    ACTIVE_HOLD --> RELEASED: Manual release / Payment failed
    ACTIVE_HOLD --> PENDING_PAYMENT: POST /reservations
    PENDING_PAYMENT --> CONFIRMED: Payment SUCCEEDED (held_units -> booked_units)
    PENDING_PAYMENT --> FAILED: Payment FAILED (releases held_units)
    CONFIRMED --> CANCELLED: Cancel with 0 refund (releases booked_units)
    CONFIRMED --> REFUNDED: Cancel with refund > 0 (releases booked_units)
```
