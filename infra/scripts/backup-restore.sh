#!/usr/bin/env bash
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"

BACKUP_FILE="$BACKUP_DIR/tripsphere_${TIMESTAMP}.dump"

echo "[1/2] Creating PostgreSQL backup -> $BACKUP_FILE"
docker compose exec -T postgres pg_dump -U "${POSTGRES_USER:-tripsphere}" -Fc "${POSTGRES_DB:-tripsphere}" > "$BACKUP_FILE"

echo "[2/2] Verifying archive integrity with pg_restore --list"
docker compose exec -T postgres pg_restore --list < "$BACKUP_FILE" > /dev/null
echo "Backup verified successfully: $BACKUP_FILE"
