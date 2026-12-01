# Railway Deployment — MindsEYE ISP Billing Demo

Deploys the full stack (Web PWA + API + PostgreSQL + Redis) to Railway in ~15 minutes.
The web app is an installable PWA — once deployed it can be "Add to Home Screen" on
Android (Chrome) and iPhone (Safari). HTTPS is automatic.

## Architecture on Railway

```
┌─────────────┐   ┌─────────────┐   ┌──────────────┐
│  web (Next) │──▶│  api (Nest) │──▶│ PostgreSQL   │
│  :3000      │   │  :4000      │──▶│ (Railway DB) │
└─────────────┘   └─────────────┘   └──────────────┘
                        │
                        ▼
                  ┌──────────┐
                  │  Redis   │
                  └──────────┘
```

Migrations run automatically when the API container starts
(`prisma migrate deploy` in the Dockerfile CMD).

## Step 1 — Create the project

1. Go to https://railway.app → **New Project** → **Deploy from GitHub repo** → select `KofiMenz/ISP`.
2. Railway will ask which service to create — choose **"Add a service later" / empty project** if prompted; we add services manually so each gets the right Dockerfile.

## Step 2 — Add databases

1. **+ New** → **Database** → **Add PostgreSQL**.
2. **+ New** → **Database** → **Add Redis**.

## Step 3 — API service

1. **+ New** → **GitHub Repo** → `KofiMenz/ISP`.
2. Service settings:
   - **Root Directory:** leave empty (repo root)
   - **Builder:** Dockerfile
   - **Dockerfile Path:** `infrastructure/docker/Dockerfile.api`
3. **Variables** tab — add:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (reference the Postgres service) |
   | `REDIS_URL` | `${{Redis.REDIS_URL}}` |
   | `JWT_ACCESS_SECRET` | `openssl rand -hex 32` output |
   | `JWT_REFRESH_SECRET` | different `openssl rand -hex 32` output |
   | `SESSION_SECRET` | another random hex |
   | `CREDENTIAL_ENCRYPTION_KEY` | `openssl rand -hex 32` (64 hex chars) |
   | `CORS_ORIGINS` | `https://<your-web-domain>` (set after Step 4, or `*` temporarily) |
   | `NODE_ENV` | `production` |
   | `API_PORT` | `4000` |

4. **Settings → Networking → Generate Domain** → copy the `https://….up.railway.app` URL. This is `API_URL` for the web service.

## Step 4 — Web service

1. **+ New** → **GitHub Repo** → `KofiMenz/ISP` again.
2. Service settings:
   - **Builder:** Dockerfile
   - **Dockerfile Path:** `infrastructure/docker/Dockerfile.web`
3. **Variables:**

   | Variable | Value |
   |---|---|
   | `NEXT_PUBLIC_API_URL` | `https://<api-domain>.up.railway.app` (no trailing slash) |

   > `NEXT_PUBLIC_API_URL` is inlined at **build time** — set it before the first deploy, or redeploy after changing it.

4. **Settings → Networking → Generate Domain** → this is your demo URL.
5. Go back to the API service and set `CORS_ORIGINS=https://<web-domain>` exactly, then redeploy API.

## Step 5 — Seed the demo admin

Migrations already ran on API boot. Create the demo tenant + admin login from your
local machine (no Docker needed — only needs the remote `DATABASE_URL`):

```powershell
cd packages\database
$env:DATABASE_URL="postgresql://..."   # copy from Railway Postgres service variables
$env:SEED_ADMIN_EMAIL="admin@mindeye.demo"
$env:SEED_ADMIN_PASSWORD="<choose-a-strong-demo-password>"
npm run seed
```

Then sign in at `https://<web-domain>/login`.

## Step 6 — Install on phones (PWA)

- **Android:** open the URL in Chrome → ⋮ menu → **Install app** / **Add to Home screen**
- **iPhone:** open in Safari → Share → **Add to Home Screen**

The service worker caches the app shell; `/api/` calls always go to the network.

## Demo data

The seed creates the tenant `mindeye-cr8tive` and one admin user. Customers,
packages, vouchers etc. are created through the UI — or extend `seed.ts` for a
richer demo dataset.

## Updating

Push to `main` → Railway auto-deploys both services (enable "Wait for CI" off for
speed). Migrations apply on every API boot — keep them backward-compatible.

## Cost note

Railway bills per service usage; Postgres + Redis + 2 services on the trial/hobby
tier is enough for a demo. Sleep/idle behavior depends on plan — the first request
after idle may be slow while containers wake.

## Troubleshooting

- **API crash loop:** check logs — usually missing `CREDENTIAL_ENCRYPTION_KEY`
  (must be exactly 64 hex chars) or bad `DATABASE_URL`.
- **Login CORS error:** `CORS_ORIGINS` on API must exactly match the web domain
  (scheme + host, no trailing slash).
- **Blank page after deploy:** `NEXT_PUBLIC_API_URL` was unset at build time —
  set it and redeploy the web service.
- **PWA not installable:** must be HTTPS (Railway domains are) and manifest +
  icons must load — check `https://<domain>/manifest.webmanifest` returns 200.
