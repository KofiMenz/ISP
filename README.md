# MindsEYE ISP Billing

Commercial ISP billing and network management platform by **MindsEYE Cr8tive Ltd.**
Primary market: Ghana (GHS, Africa/Accra). Multi-tenant SaaS capable.

## Stack

| Layer    | Tech |
|----------|------|
| Web      | Next.js 15, React 19, TypeScript, Tailwind CSS |
| API      | NestJS 10, TypeScript, REST + Swagger, WebSocket-ready |
| Mobile   | React Native + Expo (Phase 13) |
| Database | PostgreSQL 16 + Prisma 6 |
| Cache    | Redis 7 + BullMQ |
| Network  | FreeRADIUS 3.2, MikroTik RouterOS API, vendor adapters |
| Infra    | Docker Compose, Nginx (production) |

## Repository layout

```
apps/
  web/        Admin dashboard (Next.js)
  api/        REST API (NestJS)
  mobile/     Customer/staff mobile app (Expo) — Phase 13
packages/
  database/   Prisma schema, migrations, seed
  shared/     Shared enums, permissions, DTOs
infrastructure/
  docker/     Dockerfiles
  freeradius/ FreeRADIUS config
  deployment/ Production deployment assets
docs/         Architecture, API, setup guides
```

## Quick start (Windows 11, PowerShell)

Prerequisites: Node.js LTS (≥20), npm ≥10, Docker Desktop with WSL 2.

```powershell
# 1. Clone and install
git clone <repo-url> MINDEYE-ISP-BILLING
cd MINDEYE-ISP-BILLING
npm install

# 2. Environment
copy .env.example .env
# Edit .env — generate secrets:
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"   # JWT secrets
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # CREDENTIAL_ENCRYPTION_KEY

# 3. Infrastructure (Postgres + Redis)
docker compose up -d postgres redis

# 4. Database
npm run db:generate
npm run db:migrate          # creates schema (requires DB running)
npm run db:seed             # roles, permissions, admin user

# 5. Run
npm run dev:web             # http://localhost:3000
npm run dev:api             # http://localhost:4000  (Swagger: /docs)
```

See `docs/setup/windows-setup.md` for the full guide.

## Default seeded admin

- Email: `admin@mindeye.local` (override via `SEED_ADMIN_EMAIL`)
- Password: `ChangeMe!123` (override via `SEED_ADMIN_PASSWORD`) — **change immediately**

## Documentation

- `docs/architecture/overview.md` — system architecture
- `docs/setup/windows-setup.md` — Windows dev environment setup
- `docs/api/` — API documentation (Swagger at `/docs` when API runs)
- `PHASE_COMPLETION_REPORT.md` — phase-by-phase delivery status

## License / ownership

Proprietary — all rights reserved by **MindsEYE Cr8tive Ltd.**
