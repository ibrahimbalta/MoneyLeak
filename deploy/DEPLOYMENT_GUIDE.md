# Production Deployment Guide (HTTPS + PostgreSQL + Backups)

1. Provision a Linux server (Ubuntu 22.04/24.04) with Docker & Docker Compose v2.
2. Point your DNS A-record (e.g., `audit.yourcompany.com`) to the server's public IP.
3. Copy `.env.example` to `deploy/.env` and set strong production secrets:
   - `APP_DOMAIN=audit.yourcompany.com`
   - `ADMIN_EMAIL=security@yourcompany.com`
   - `POSTGRES_USER=moneyleak`
   - `POSTGRES_PASSWORD=<strong-32-char-password>`
   - `SECRET_KEY=<64-char-hex-secret>`
4. Launch the full HTTPS stack:
   ```bash
   cd deploy
   docker compose -f docker-compose.prod.yml --env-file .env up -d --build
   ```
5. Caddy automatically issues and renews TLS certificates via Let's Encrypt and enforces HSTS + security headers.
6. Schedule nightly PostgreSQL backups (`chmod +x deploy/backup_postgres.sh`):
   ```cron
   0 2 * * * /path/to/MoneyLeak/deploy/backup_postgres.sh >> /var/log/moneyleak-backup.log 2>&1
   ```
