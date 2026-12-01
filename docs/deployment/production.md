# MindsEYE ISP Billing — Production Deployment (Linux VPS)

Target: single VPS, Docker Compose, Nginx reverse proxy, HTTPS via Let's Encrypt.

## Architecture

```
Internet → Nginx (TLS, :443)
            ├── /            → web (Next.js, :3000)
            ├── /api/        → api (NestJS, :4000)
            ├── /portal/     → web portal (same Next.js app)
            └── /radius/     → FreeRADIUS (:1812/:1813 UDP, NAS clients only)

PostgreSQL 16 + Redis 7 via docker-compose.
FreeRADIUS container for hotspot/PPPoE auth+accounting.
```

## 1. Provision

```bash
# Ubuntu 24.04 LTS
sudo apt update && sudo apt install -y docker.io docker-compose-v2 nginx certbot python3-certbot-nginx
sudo usermod -aG docker $USER   # re-login
```

## 2. Deploy

```bash
git clone <repo> && cd MINDEYE-ISP-BILLING
cp .env.example .env   # fill ALL secrets — see docs/setup/env.md
# Generate secrets:
openssl rand -hex 32   # JWT_SECRET, SESSION_SECRET, ENCRYPTION_KEY (32-byte hex)

# Build + start
docker compose -f infrastructure/docker/docker-compose.prod.yml up -d --build

# Run migrations + seed
docker compose -f infrastructure/docker/docker-compose.prod.yml exec api npx prisma migrate deploy
```

## 3. Nginx

Copy `infrastructure/nginx/mindeye.conf` to `/etc/nginx/sites-available/mindeye`,
set `server_name`, then:

```bash
sudo ln -s /etc/nginx/sites-available/mindeye /etc/nginx/sites-enabled/
sudo certbot --nginx -d billing.example.com -d portal.example.com
sudo nginx -t && sudo systemctl reload nginx
```

## 4. FreeRADIUS

- NAS clients = your MikroTik routers (`nas` table in `infrastructure/freeradius/sql/schema.sql`,
  or REST `/api/v1/radius/nas` for dynamic registration).
- Point MikroTik RADIUS client at the VPS UDP 1812/1813.
- sql module reads `radcheck`/`radreply`/`radacct` — the reconciliation worker maps
  accounting rows to `RadiusSession`/`UsageRecord`.

## 5. Backups

```bash
# Daily pg_dump (cron)
0 2 * * * docker compose -f infrastructure/docker/docker-compose.prod.yml exec -T db \
  pg_dump -U mindeye mindeye | gzip > /backups/mindeye-$(date +\%F).sql.gz
# Retain 30 days; copy off-box (S3/B2/rclone).
```

## 6. Updates / rollback

```bash
git pull && docker compose -f infrastructure/docker/docker-compose.prod.yml up -d --build
# Migrations are forward-only; take a DB backup before upgrading.
# Rollback: git checkout <prev-tag> && up -d --build (only safe if no destructive migrations).
```

## 7. Monitoring

- `GET /api/v1/health/ready` for uptime checks (DB + Redis).
- Router health sweep runs inside the API (`MONITOR_INTERVAL_MINUTES`).
- NetworkEvents surface offline routers in the dashboard.

## Environment separation

| Env | Compose file | Notes |
|---|---|---|
| dev | `docker-compose.yml` (root) | hot reload, seeded demo tenant |
| staging | `docker-compose.prod.yml` + `.env.staging` | prod-like, sandbox payment keys |
| prod | `docker-compose.prod.yml` + `.env` | live keys, TLS, backups |
