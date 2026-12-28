# TripSphere Production Deployment Guide (Assessment 14)

## 1. Environment Separation
- Never commit `.env` files. Copy `.env.example` to `.env.staging` or `.env.production` on the host with strong random secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `PAYMENT_WEBHOOK_SECRET`).
- Keep PostgreSQL and Redis on an internal Docker network without exposing `5432`/`6379` publicly in production.

## 2. HTTPS & Reverse Proxy
- Place `infra/docker/nginx.conf` in front of `web:3000` and `api:4000` with TLS certificates provisioned via Certbot / Let's Encrypt.

## 3. Backups & Monitoring
- Run `./infra/scripts/backup-restore.sh` on a cron schedule to create and verify PostgreSQL custom-format dumps (`pg_dump -Fc` + `pg_restore --list`).
- Monitor `/health` and `/ready` on both `api:4000` and `pricing-search:8000`.
