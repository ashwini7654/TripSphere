# TripSphere — Travel Search, Hotel Inventory & Reservation Platform

TripSphere is a full-stack travel search, hotel inventory, and reservation platform built with **Next.js (App Router)**, **Node.js / Express**, **Python / FastAPI**, **PostgreSQL**, and **Redis / BullMQ**.

## Architecture

- **`apps/web`** — Next.js App Router (TypeScript, Tailwind CSS, TanStack Query): Traveler search & booking UI, Property Manager portal, Support/Admin views.
- **`apps/api`** — Express.js + Prisma (TypeScript): Authentication/RBAC, inventory holds & concurrency-safe reservations, payment sandbox, webhooks, cancellations/refunds, BullMQ workers.
- **`services/pricing-search`** — FastAPI + Pydantic (Python 3): Decimal-precision pricing engine, availability aggregation, explainable search ranking, and destination analytics.
- **PostgreSQL 16** — System of record with strict relational constraints and transactional row-level locking (`SELECT ... FOR UPDATE`).
- **Redis 7** — Caching, rate limiting, and BullMQ job queues (hold expiration, email notifications, provider sync).

## Prerequisites

- Node.js 22+
- Python 3.11+
- Docker & Docker Compose
- PostgreSQL 16 & Redis 7 (if running outside Docker)

## Quick Start (Docker Compose)

```bash
cp .env.example .env
docker compose up --build
```

- Web UI: http://localhost:3000
- Booking API: http://localhost:4000/health | Swagger Docs: http://localhost:4000/api-docs
- Pricing & Search Service: http://localhost:8000/health | FastAPI Docs: http://localhost:8000/docs
- Mailpit (Email Sandbox UI): http://localhost:8025

## Local Development

```bash
# 1. Start PostgreSQL & Redis
docker compose up -d postgres redis mailpit

# 2. Run database migrations & seed
cd apps/api
npm install
npx prisma migrate deploy
npx prisma db seed

# 3. Start services
npm run dev          # Express API on :4000
# In services/pricing-search: uvicorn app.main:app --reload --port 8000
# In apps/web: npm run dev (Next.js on :3000)
```

## Testing

```bash
# Express API (unit, integration, concurrency, security)
npm --workspace=apps/api test

# Python Pricing & Search (pytest)
cd services/pricing-search && pytest

# Next.js Frontend & E2E
npm --workspace=apps/web test
```
