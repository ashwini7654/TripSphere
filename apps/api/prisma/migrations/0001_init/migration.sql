-- TripSphere Initial Schema Migration (Assessment 03)
-- Includes domain CHECK constraints to enforce inventory & pricing invariants at the DB layer.

CREATE TYPE "UserRole" AS ENUM ('TRAVELER', 'PROPERTY_MANAGER', 'SUPPORT_AGENT', 'ADMIN');
CREATE TYPE "HoldStatus" AS ENUM ('ACTIVE', 'CONVERTED', 'EXPIRED', 'RELEASED');
CREATE TYPE "ReservationStatus" AS ENUM ('PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'FAILED', 'REFUNDED');
CREATE TYPE "PaymentStatus" AS ENUM ('INITIATED', 'SUCCEEDED', 'FAILED', 'REFUNDED');
CREATE TYPE "RefundStatus" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');
CREATE TYPE "CancellationPolicyType" AS ENUM ('FLEXIBLE', 'MODERATE', 'STRICT', 'NON_REFUNDABLE');

CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "email" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "full_name" TEXT NOT NULL,
  "phone" TEXT,
  "role" "UserRole" NOT NULL DEFAULT 'TRAVELER',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE TABLE "refresh_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "token_hash" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE
);
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

CREATE TABLE "properties" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "manager_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "city" TEXT NOT NULL,
  "country" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "latitude" DOUBLE PRECISION NOT NULL,
  "longitude" DOUBLE PRECISION NOT NULL,
  "star_rating" DOUBLE PRECISION NOT NULL DEFAULT 4.0,
  "amenities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "cancellation_policy" "CancellationPolicyType" NOT NULL DEFAULT 'MODERATE',
  "check_in_time" TEXT NOT NULL DEFAULT '15:00',
  "check_out_time" TEXT NOT NULL DEFAULT '11:00',
  "is_published" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "properties_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "properties_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "users"("id")
);
CREATE UNIQUE INDEX "properties_slug_key" ON "properties"("slug");
CREATE INDEX "properties_city_country_idx" ON "properties"("city", "country");
CREATE INDEX "properties_manager_id_idx" ON "properties"("manager_id");

CREATE TABLE "room_types" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "property_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "max_guests" INTEGER NOT NULL,
  "base_price_cents" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "total_units" INTEGER NOT NULL,
  "amenities" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "room_types_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "room_types_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id") ON DELETE CASCADE,
  CONSTRAINT "room_types_positive_values_chk" CHECK ("max_guests" > 0 AND "base_price_cents" > 0 AND "total_units" > 0)
);
CREATE INDEX "room_types_property_id_idx" ON "room_types"("property_id");

CREATE TABLE "rate_plans" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "room_type_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "start_date" DATE NOT NULL,
  "end_date" DATE NOT NULL,
  "price_multiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
  "min_nights" INTEGER NOT NULL DEFAULT 1,
  "discount_percent" DOUBLE PRECISION NOT NULL DEFAULT 0,
  "is_refundable" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "rate_plans_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "rate_plans_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "room_types"("id") ON DELETE CASCADE,
  CONSTRAINT "rate_plans_date_range_chk" CHECK ("end_date" >= "start_date")
);
CREATE INDEX "rate_plans_room_type_id_start_date_end_date_idx" ON "rate_plans"("room_type_id", "start_date", "end_date");

CREATE TABLE "room_inventory" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "room_type_id" UUID NOT NULL,
  "date" DATE NOT NULL,
  "total_units" INTEGER NOT NULL,
  "held_units" INTEGER NOT NULL DEFAULT 0,
  "booked_units" INTEGER NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "room_inventory_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "room_inventory_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "room_types"("id") ON DELETE CASCADE,
  CONSTRAINT "room_inventory_bounds_chk" CHECK (
    "total_units" >= 0 AND
    "held_units" >= 0 AND
    "booked_units" >= 0 AND
    ("held_units" + "booked_units") <= "total_units"
  )
);
CREATE UNIQUE INDEX "room_inventory_room_type_id_date_key" ON "room_inventory"("room_type_id", "date");
CREATE INDEX "room_inventory_room_type_id_date_idx" ON "room_inventory"("room_type_id", "date");

CREATE TABLE "inventory_holds" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "room_type_id" UUID NOT NULL,
  "check_in_date" DATE NOT NULL,
  "check_out_date" DATE NOT NULL,
  "units" INTEGER NOT NULL DEFAULT 1,
  "status" "HoldStatus" NOT NULL DEFAULT 'ACTIVE',
  "idempotency_key" TEXT NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "inventory_holds_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "inventory_holds_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id"),
  CONSTRAINT "inventory_holds_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "room_types"("id"),
  CONSTRAINT "inventory_holds_dates_chk" CHECK ("check_out_date" > "check_in_date" AND "units" > 0)
);
CREATE UNIQUE INDEX "inventory_holds_idempotency_key_key" ON "inventory_holds"("idempotency_key");
CREATE INDEX "inventory_holds_status_expires_at_idx" ON "inventory_holds"("status", "expires_at");
CREATE INDEX "inventory_holds_user_id_idx" ON "inventory_holds"("user_id");

CREATE TABLE "reservations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "booking_code" TEXT NOT NULL,
  "user_id" UUID NOT NULL,
  "property_id" UUID NOT NULL,
  "room_type_id" UUID NOT NULL,
  "hold_id" UUID,
  "check_in_date" DATE NOT NULL,
  "check_out_date" DATE NOT NULL,
  "units" INTEGER NOT NULL DEFAULT 1,
  "guests_count" INTEGER NOT NULL,
  "status" "ReservationStatus" NOT NULL DEFAULT 'PENDING_PAYMENT',
  "total_amount_cents" INTEGER NOT NULL,
  "tax_amount_cents" INTEGER NOT NULL DEFAULT 0,
  "discount_amount_cents" INTEGER NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "cancellation_policy_snapshot" "CancellationPolicyType" NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "confirmed_at" TIMESTAMP(3),
  "cancelled_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "reservations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "reservations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id"),
  CONSTRAINT "reservations_property_id_fkey" FOREIGN KEY ("property_id") REFERENCES "properties"("id"),
  CONSTRAINT "reservations_room_type_id_fkey" FOREIGN KEY ("room_type_id") REFERENCES "room_types"("id"),
  CONSTRAINT "reservations_hold_id_fkey" FOREIGN KEY ("hold_id") REFERENCES "inventory_holds"("id"),
  CONSTRAINT "reservations_dates_chk" CHECK ("check_out_date" > "check_in_date" AND "units" > 0 AND "guests_count" > 0)
);
CREATE UNIQUE INDEX "reservations_booking_code_key" ON "reservations"("booking_code");
CREATE UNIQUE INDEX "reservations_hold_id_key" ON "reservations"("hold_id");
CREATE UNIQUE INDEX "reservations_idempotency_key_key" ON "reservations"("idempotency_key");
CREATE INDEX "reservations_user_id_created_at_idx" ON "reservations"("user_id", "created_at");
CREATE INDEX "reservations_property_id_check_in_date_check_out_date_idx" ON "reservations"("property_id", "check_in_date", "check_out_date");
CREATE INDEX "reservations_status_idx" ON "reservations"("status");

CREATE TABLE "guests" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "reservation_id" UUID NOT NULL,
  "full_name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT,
  "is_primary" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "guests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "guests_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id") ON DELETE CASCADE
);
CREATE INDEX "guests_reservation_id_idx" ON "guests"("reservation_id");

CREATE TABLE "payments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "reservation_id" UUID NOT NULL,
  "provider_ref" TEXT,
  "amount_cents" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "status" "PaymentStatus" NOT NULL DEFAULT 'INITIATED',
  "idempotency_key" TEXT NOT NULL,
  "failure_reason" TEXT,
  "raw_payload" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payments_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id")
);
CREATE UNIQUE INDEX "payments_provider_ref_key" ON "payments"("provider_ref");
CREATE UNIQUE INDEX "payments_idempotency_key_key" ON "payments"("idempotency_key");
CREATE INDEX "payments_reservation_id_idx" ON "payments"("reservation_id");

CREATE TABLE "webhook_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "provider" TEXT NOT NULL,
  "event_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "payload_hash" TEXT NOT NULL,
  "processed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webhook_events_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "webhook_events_provider_event_id_key" ON "webhook_events"("provider", "event_id");

CREATE TABLE "cancellations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "reservation_id" UUID NOT NULL,
  "requested_by_user_id" UUID NOT NULL,
  "reason" TEXT NOT NULL,
  "fee_amount_cents" INTEGER NOT NULL,
  "refund_amount_cents" INTEGER NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cancellations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "cancellations_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id"),
  CONSTRAINT "cancellations_requested_by_user_id_fkey" FOREIGN KEY ("requested_by_user_id") REFERENCES "users"("id")
);
CREATE UNIQUE INDEX "cancellations_reservation_id_key" ON "cancellations"("reservation_id");

CREATE TABLE "refunds" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "cancellation_id" UUID NOT NULL,
  "payment_id" UUID NOT NULL,
  "amount_cents" INTEGER NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "status" "RefundStatus" NOT NULL DEFAULT 'PENDING',
  "provider_ref" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refunds_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "refunds_cancellation_id_fkey" FOREIGN KEY ("cancellation_id") REFERENCES "cancellations"("id"),
  CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payments"("id")
);
CREATE UNIQUE INDEX "refunds_cancellation_id_key" ON "refunds"("cancellation_id");
CREATE UNIQUE INDEX "refunds_provider_ref_key" ON "refunds"("provider_ref");

CREATE TABLE "notifications" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "reservation_id" UUID,
  "channel" TEXT NOT NULL DEFAULT 'EMAIL',
  "type" TEXT NOT NULL,
  "recipient" TEXT NOT NULL,
  "subject" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'QUEUED',
  "sent_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id"),
  CONSTRAINT "notifications_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservations"("id")
);
CREATE INDEX "notifications_user_id_idx" ON "notifications"("user_id");

CREATE TABLE "audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "actor_user_id" UUID,
  "entity_type" TEXT NOT NULL,
  "entity_id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "metadata" JSONB,
  "request_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id")
);
CREATE INDEX "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");
