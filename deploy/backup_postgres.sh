#!/usr/bin/env bash
set -euo pipefail

# MoneyLeak Hunter — Automated PostgreSQL Backup Script (30-Day Retention)
# Run daily via cron: 0 2 * * * /opt/moneyleak/deploy/backup_postgres.sh

BACKUP_DIR="${BACKUP_DIR:-$(dirname "$0")/backups}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-moneyleak-postgres-prod}"
PG_USER="${POSTGRES_USER:-moneyleak}"
PG_DB="${POSTGRES_DB:-moneyleak_hunter}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-30}"

mkdir -p "$BACKUP_DIR"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="$BACKUP_DIR/${PG_DB}_${TIMESTAMP}.sql.gz"

echo "[$(date -u)] Starting PostgreSQL backup -> $OUT_FILE"
docker exec "$CONTAINER_NAME" pg_dump -U "$PG_USER" -d "$PG_DB" --no-owner --no-acl | gzip > "$OUT_FILE"

echo "[$(date -u)] Pruning backups older than ${RETENTION_DAYS} days"
find "$BACKUP_DIR" -type f -name "*.sql.gz" -mtime +"$RETENTION_DAYS" -delete

echo "[$(date -u)] Backup completed successfully ($(du -h "$OUT_FILE" | cut -f1))."
