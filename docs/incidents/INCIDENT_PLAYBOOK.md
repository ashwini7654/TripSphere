# TripSphere Incident Simulation & RCA Playbook (Assessment 15)

| Scenario | Root Cause | Mitigation & Prevention |
| :--- | :--- | :--- |
| **1. Double Booking Race** | Concurrent requests reading `available >= 1` before either writes. | `SELECT ... FROM room_inventory ... ORDER BY date ASC FOR UPDATE` inside a PostgreSQL transaction + DB `CHECK (held_units + booked_units <= total_units)`. |
| **2. Stale Inventory (Expired Hold)** | Traveler abandons checkout after hold creation. | `holdSweeper` worker + `expiresAt` check at reservation confirmation atomically decrement `held_units`. |
| **3. Payment / Booking Mismatch** | Payment fails or webhook arrives twice. | `processSandboxPayment` transitions failed payments to `FAILED` + releases `held_units`; `webhook_events` unique `(provider, event_id)` deduplicates callbacks. |
| **4. Cancellation Failure** | Partial update leaves `booked_units` locked after refund. | Cancellation, inventory release, and refund creation execute in a single ACID transaction. |
| **5. Pricing Service Outage** | `pricing-search` container unreachable during checkout. | `pricing.client.ts` enforces a 2.5s timeout and falls back to deterministic server-side quote/cancellation calculation. |
