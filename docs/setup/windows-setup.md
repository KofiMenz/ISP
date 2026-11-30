# Windows 11 Development Setup — PowerShell

## 1. Prerequisites

```powershell
# Verify
node --version     # >= 20 (LTS)
npm --version      # >= 10
docker --version   # Docker Desktop (requires WSL 2 backend)
git --version
```

Install Node.js LTS from https://nodejs.org and Docker Desktop from
https://docker.com/products/docker-desktop (enable WSL 2 integration).

## 2. Clone & install

```powershell
cd C:\Users\katie\OneDrive\Documents
git clone <repo-url> MINDEYE-ISP-BILLING
cd MINDEYE-ISP-BILLING
npm install
```

> Mobile app dependencies (Expo) are heavy. To install without them during
> early phases, temporarily remove `apps/mobile` from the `workspaces` array
> in the root `package.json`, or just let the full install run.

## 3. Environment

```powershell
copy .env.example .env
```

Generate secrets and paste into `.env`:

```powershell
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"  # JWT_ACCESS_SECRET / JWT_REFRESH_SECRET / SESSION_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"  # CREDENTIAL_ENCRYPTION_KEY (64 hex)
```

## 4. Start infrastructure

```powershell
docker compose up -d postgres redis
docker compose ps          # wait for healthy
```

Optional RADIUS (Phase 6+):

```powershell
docker compose --profile radius up -d
```

## 5. Database

```powershell
npm run db:generate        # generate Prisma client
npm run db:migrate         # apply migrations (creates tables)
npm run db:seed            # roles, permissions, admin user, default tenant
```

If `db:migrate` prompts for a migration name, accept the default.

## 6. Run applications

```powershell
# Terminal 1 — API
npm run dev:api            # http://localhost:4000  Swagger: http://localhost:4000/docs

# Terminal 2 — Web dashboard
npm run dev:web            # http://localhost:3000
```

## 7. Verify

- API health: `Invoke-RestMethod http://localhost:4000/api/v1/health`
- Readiness (DB): `Invoke-RestMethod http://localhost:4000/api/v1/health/ready`
- Web: open http://localhost:3000 — dashboard should show API "online" and
  Database "connected" badges.

## 8. Common issues

| Symptom | Fix |
|---|---|
| `ECONNREFUSED 5432` | `docker compose up -d postgres`; check `docker compose ps` |
| Prisma can't reach DB | Ensure `DATABASE_URL` in `.env` matches compose credentials |
| `npm` script blocked (PowerShell) | Use `npm.cmd` or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` |
| Port in use | Change `API_PORT`/`WEB_PORT` in `.env` / `next dev -p` |
