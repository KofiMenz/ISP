# PHASE COMPLETION REPORTS — MindsEYE ISP Billing

---

## PHASE 6 — MikroTik Integration & Router Management (partial — RADIUS accounting pending)

**Date:** 2026-12-01

### 1. Completed features

- **Router CRUD**: register/edit/remove routers (MikroTik, UniFi, Omada, Ruijie/Reyee, Generic) with host, API port, model, location, notes; soft delete
- **Credential security**: API username/password/secret stored AES-256-GCM encrypted (`RouterCredential.*Enc`); credentials are NEVER included in API responses — reads return metadata only; rotation supported via update
- **Vendor adapter architecture**: `RouterAdapter` interface + `RouterAdapterFactory` + capability matrix endpoint (`GET /routers/capabilities`)
- **MikroTik adapter** (real implementation, `node-routeros`): health check (`/system/resource`, `/system/identity` → CPU/mem/uptime/identity/latency), live PPPoE + hotspot session listing, session disconnect, reboot
- **Stub adapters** for UniFi/Omada/Ruijie/Generic registered with honest capability flags (Phase 7 fills implementations)
- **Live health checks**: `POST /routers/:id/check` persists status (ONLINE/OFFLINE) + `lastSeenAt`, writes `NetworkEvent` + `AuditLog`
- **Live sessions**: `GET /routers/:id/sessions?service=pppoe|hotspot` (returns `supported:false` when vendor/firmware lacks support), `POST /routers/:id/disconnect`
- **RADIUS session records**: `GET /sessions` — paginated, searchable RadiusSession history with active-count
- **Auto-provisioning**: `RouterCapability` row seeded from the vendor capability matrix on router creation
- Web `/routers` page: list with status badges, add-router form (credentials marked encrypted), check button, vendor capability matrix table

### 2. Files created

- API: `src/network/{types.ts,network.module.ts,router-adapter.factory.ts,adapters/mikrotik.adapter.ts}`, `src/routers/*`, `src/sessions/*`
- Web: `src/app/routers/page.tsx`
- Deps: `node-routeros` (replaces `routeros-client` wrapper after API review)

### 3. Database changes

- None (uses `Router`, `RouterCredential`, `RouterCapability`, `RadiusSession`, `NetworkEvent`, `AuditLog`).

### 4. APIs implemented

`GET|POST /routers`, `GET|PATCH|DELETE /routers/:id`, `GET /routers/capabilities`, `POST /routers/:id/check`, `GET /routers/:id/sessions`, `POST /routers/:id/disconnect`, `GET /sessions`

### 5. Tests executed

- `nest build`, `next build` clean.
- MikroTik adapter is code-complete but **not hardware-verified** — no physical router or lab device available; adapter error paths are exercised defensively. Honest status: integration interface + simulated verification only.

### 6. Known issues / remaining

- **FreeRADIUS accounting ingest** (`radacct` → `RadiusSession`/`RadiusAccounting` reconciliation, interim updates, idempotent dedupe) is NOT yet implemented — requires the RADIUS SQL schema + a reconciliation worker. Queued next.
- UniFi/Omada/Ruijie adapters are stubs pending Phase 7.
- Scheduled health checks (polling workers with safe intervals) land in Phase 12.

### 7. Security considerations

- Credentials encrypted at rest (AES-256-GCM), decrypted only inside adapter calls — never serialized to clients.
- `routers.credentials.write` permission reserved for credential rotation flows.
- Disconnect/check actions audited.

---

## PHASE 5 — Voucher Management

**Date:** 2026-12-01

### 1. Completed features

- **Secure code generation**: `crypto.randomInt` over a confusion-free alphabet (no 0/O/1/I), format `XXXX-XXXX-XXXX`, SHA-256 `codeHash` for lookup, DB-level uniqueness with collision retry (up to 3× count)
- **Bulk generation**: up to 5000 per batch in a `VoucherBatch` (name, package, price, currency, expiry); per-voucher price/currency/package snapshot
- **Lifecycle**: UNSOLD → SOLD → REDEEMED (+ ACTIVATED/EXPIRED/CANCELLED), single-redemption enforced in a transaction; expiry checked at redemption
- **Redemption**: `POST /vouchers/redeem` atomically marks voucher redeemed AND creates+activates a `Subscription` (source=VOUCHER) with expiry computed from the package — the same code path the captive portal will call
- **Sales tracking**: `mark-sold`, batch `soldCount`, per-status counts
- **CSV export** of codes per batch/all; printable voucher sheet page with QR codes (`qrcode` lib, payload `MIND-EYE-VOUCHER:<code>`)
- Web `/vouchers` page: batch cards with status breakdown, filters (status/batch/search), generate form, cancel action; `/vouchers/print?batch=` printable sheet

### 2. Files created

- API: `src/vouchers/{voucher-code.ts,voucher-code.spec.ts,vouchers.service.ts,vouchers.controller.ts,vouchers.module.ts}`
- Web: `src/app/vouchers/page.tsx`, `src/app/vouchers/print/page.tsx`
- Deps: `qrcode`, `@types/qrcode` (web)
- Modified: `src/app.module.ts`

### 3. Database changes

- None (uses existing `Voucher`, `VoucherBatch`, `Subscription`, `AuditLog`).

### 4. APIs implemented

`GET /vouchers`, `GET /vouchers/:id`, `GET /vouchers/batches`, `GET /vouchers/export` (CSV), `POST /vouchers/generate`, `POST /vouchers/:id/mark-sold`, `POST /vouchers/redeem`, `POST /vouchers/:id/cancel`

### 5. Tests executed

- jest: **12/12 passed** — new `voucher-code.spec.ts` verifies format, 5000-code uniqueness, hash normalization
- `nest build`, `next build` clean

### 6. Known issues

- QR encodes the voucher code only; portal redemption URL binding lands with captive portal (Phase 9).
- Agent voucher allocation/commissions land in Phase 10 (schema ready).
- Printable sheet is functional HTML→print; branded PDF templates land with billing/invoice PDF work (Phase 8).

### 7. Security considerations

- Codes are CSPRNG-random — not sequential, not predictable.
- Lookup by SHA-256 hash only; raw codes not used as DB keys beyond the tenant-scoped unique index.
- Redemption is transactional: voucher state + subscription creation commit or roll back together.
- REDEEMED vouchers cannot be reused; CANCELLED/EXPIRED rejected explicitly.

---

## PHASE 4 — Packages & Subscription Engine

**Date:** 2026-12-01

### 1. Completed features

- **Package management**: full CRUD — name, type (HOURLY→ANNUAL, DATA_BASED, UNLIMITED, CUSTOM), price+currency, durationMinutes, dataLimitBytes, download/upload Kbps, deviceLimit, validityDays, serviceType (HOTSPOT/PPPOE/BOTH), autoRenew, applicableRouterIds, active flag
- Shape validation: time-based types require `durationMinutes`; DATA_BASED requires `dataLimitBytes`
- Deactivation (soft — keeps history); list filters (type, serviceType, active, search) + pagination
- **Subscription engine**: create (PENDING), activate (computes `expiresAt` = min(duration, validity)), suspend/resume/cancel, renew, idempotent activate, `expireDueSubscriptions()` sweep for the future scheduler
- Activation sources tracked (`MANUAL|VOUCHER|PAYMENT|AUTO_RENEW`); `paymentId` link reserved for Phase 8
- **Locations module**: CRUD for customer/router assignment areas (delete guarded by references)
- Web `/packages` page: filterable table, create/edit form with conditional required fields, deactivate action

### 2. Files created

- API: `src/packages/*`, `src/subscriptions/*`, `src/locations/*`
- Web: `src/app/packages/page.tsx`
- Modified: `src/app.module.ts`

### 3. Database changes

- None (uses existing `Package`, `Subscription`, `Location`, `AuditLog`).

### 4. APIs implemented

`GET|POST /packages`, `GET|PATCH /packages/:id`, `POST /packages/:id/deactivate`,
`GET|POST /subscriptions`, `GET /subscriptions/:id`, `POST /subscriptions/:id/{activate,suspend,cancel,resume,renew}`,
`GET|POST /locations`, `PATCH|DELETE /locations/:id`

### 5. Tests executed

- `nest build` clean; `next build` clean (`/packages` 6.92 kB); jest 9/9 unchanged.
- DB-backed paths pending Postgres (environment limitation, unchanged).

### 6. Known issues

- `expireDueSubscriptions()` has no scheduler wired yet — BullMQ repeatable job lands with monitoring phase (Phase 12); method is exported and ready.
- Subscription↔router enforcement (bandwidth/credentials push) lands with router adapters (Phase 6).
- Web subscriptions list UI deferred — customer detail view will surface subscriptions in Phase 6/9.

### 7. Security considerations

- All writes tenant-scoped and audited; packages/subscriptions cannot cross tenants.
- Activation requires verified-payment path in production flows — `activateNow` is an explicit staff override, permission-gated (`subscriptions.write`).

---

## PHASE 3 — Customer Management

**Date:** 2026-12-01

### 1. Completed features

- Customer CRUD: create (auto `CUST-XXXXXX` code + profile row), read (detail incl. subscriptions & payments), update, soft-delete (blocked while active subscriptions exist)
- Account status workflow: suspend / reactivate with audit log entries
- Ghana phone normalization (`0244…`/`233…`/`+233…` → `+233…`)
- Duplicate phone prevention per tenant
- Search (name/phone/email/code), filters (status, category, location), pagination
- Bulk JSON import (max 5000, per-row error reporting, skips duplicates)
- CSV export endpoint (`GET /customers/export`)
- Notes field, categories, location assignment
- Web UI: `/customers` page — searchable/filterable table, inline create form, suspend/reactivate actions, CSV export, pagination, permission-gated controls, sign-in gate

### 2. Files created

- API: `src/customers/{customers.module,customers.controller,customers.service}.ts`, `src/customers/dto/customer.dto.ts`
- Web: `src/app/customers/page.tsx`
- Modified: `src/app.module.ts`

### 3. Database changes

- None (uses existing `Customer`, `CustomerProfile`, `AuditLog`).

### 4. APIs implemented

`GET /customers` (search/filter/paginate), `GET /customers/export` (CSV), `POST /customers/import`, `GET|POST /customers`, `PATCH /customers/:id`, `POST /customers/:id/suspend|reactivate`, `DELETE /customers/:id` — all permission-guarded and tenant-scoped.

### 5. Tests executed

- `nest build` clean; `next build` clean (customers page 6.16 kB); jest suite unchanged 9/9.
- DB-backed paths pending Postgres availability (same environment limitation as Phase 2).

### 6. Known issues

- Customer detail drawer/subscription history UI is API-ready (`GET /customers/:id` returns subscriptions+payments) but the web detail view lands with the subscriptions module (Phase 4) to avoid duplicate UI.
- CSV import accepts JSON payload (documented in Swagger); file-upload CSV parsing can be added if needed.

### 7. Security considerations

- All queries tenant-scoped via `actor.tenantId`; super admins get tenant context only through their own tenant (customers are tenant-owned).
- Destructive delete is soft-delete + guarded against active subscriptions; suspension is audited.
- Export requires `customers.export` permission; PII not logged.

---

## PHASE 2 — Authentication, Users, Roles, Permissions & Tenant Management

**Date:** 2026-12-01

### 1. Completed features

- **Authentication**: staff login (`POST /auth/login`), refresh-token rotation (`POST /auth/refresh`), logout with session revocation (`POST /auth/logout`), current principal (`GET /auth/me`)
- **Password security**: Argon2id hashing via `@node-rs/argon2` (`PasswordService`)
- **Token strategy**: short-lived JWT access token (default 15m) + opaque 48-byte refresh token stored **SHA-256 hashed** in `UserSession` with rotation and revocation; HttpOnly cookies + Bearer header support
- **RBAC**: global `JwtAuthGuard` + `PermissionsGuard`; `@Public()` and `@RequirePermissions(...)` decorators; permission keys canonical in `@mindeye/shared`; super-admin bypass
- **Audit logging**: login, user create/update, password reset write `AuditLog` rows with IP/user-agent
- **Users module**: paginated tenant-scoped list, get, create (with role assignment), update (roles/status), reset-password (revokes all sessions), suspend
- **Tenants module** (super-admin): list/get/create/update/suspend; tenant creation optionally provisions an ISP_OWNER account in a transaction
- **Roles module**: list roles with permission keys
- **Crypto**: AES-256-GCM `EncryptionService` for credential/PII fields (ready for router secrets in Phase 6); env key enforced as 64-hex
- **Web**: `/login` page, `AuthProvider` context, token refresh-on-401 client, topbar shows user/roles + sign-out

### 2. Files created

- API: `src/common/decorators/{auth.decorators,current-user.decorator}.ts`, `src/common/guards/{jwt-auth.guard,permissions.guard}.ts`, `src/common/crypto/{crypto.module,password.service,encryption.service,crypto.spec}.ts`, `src/auth/*` (module/controller/service/dto), `src/users/*`, `src/tenants/*`, `src/roles/*`
- Web: `src/app/login/page.tsx`, `src/components/auth-provider.tsx`, `src/lib/auth-client.ts`
- Modified: `src/app.module.ts` (global guards + modules), `src/app/layout.tsx`, `src/components/layout/topbar.tsx`, `prisma/seed.ts` (super-admin role), `health/auth controllers` (`@Public`)

### 3. Database changes

- None — Phase 2 uses existing schema (`User`, `Role`, `Permission`, `UserSession`, `AuditLog`, `Tenant`).

### 4. APIs implemented

`POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`,
`GET|POST /users`, `GET|PATCH /users/:id`, `POST /users/:id/reset-password|suspend`,
`GET|POST /tenants`, `GET|PATCH /tenants/:id`, `POST /tenants/:id/suspend`, `GET /roles`
(all under `/api/v1`, Bearer/cookie auth, permission-guarded)

### 5. Tests executed

- jest: `configuration.spec.ts` (4) + `crypto.spec.ts` (5: AES-GCM round-trip, random IV, tamper rejection, sha256, Argon2id hash/verify) — **9/9 passed**
- `nest build` clean; `next build` clean (19 routes)
- Runtime smoke: `/health` public 200; `/users` without token → 401; `/auth/login` reachable (500 only because Postgres is not running on this machine — expected)

### 6. Known issues

- DB-backed flows (login success path, user CRUD) untested end-to-end until Docker/Postgres available; code paths reviewed, integration tests queued.
- MFA fields exist on `User`; TOTP enforcement planned for a later hardening pass.
- Permissions embedded in JWT (15m TTL); revocation propagates on refresh.

### 7. Security considerations

- Refresh tokens never stored raw; rotation on every use; logout revokes server-side.
- Password reset revokes all sessions.
- Suspended users cannot refresh (status checked on refresh).
- Cookies: `Secure` in production, `SameSite=Strict` for refresh, `Lax` for access.
- Rate limiting (120/min) applies globally; login endpoint additionally throttled by default guard.

---

## PHASE 1 — Project Foundation

**Date:** 2026-11-30

### Completed features

- npm workspaces monorepo: `apps/web`, `apps/api`, `apps/mobile`, `packages/database`, `packages/shared`
- PostgreSQL 16 + Redis 7 via `docker-compose.yml` (FreeRADIUS behind `radius` profile)
- Complete Prisma schema covering all §6 models (36 tables) + initial migration SQL
- NestJS API skeleton: env validation (zod), helmet, CORS, cookie parser, global validation pipe, throttling, Swagger at `/docs`, `/api/v1/health` + `/health/ready`
- Next.js 15 admin dashboard shell: navy/teal brand theme, dark/light mode, responsive sidebar + topbar, module navigation, honest empty/error states (no fabricated stats)
- Shared package: permission catalog, role→permission map, constants, pagination DTOs
- Expo mobile app scaffold; FreeRADIUS config skeleton; seed script; docs

### Database changes

- Initial migration `20261130000000_init` (36 tables). **Applied pending** — requires `docker compose up -d postgres` then `npm run db:migrate && npm run db:seed`.

### Tests executed (Phase 1)

- jest config spec 4/4; `nest build`, `next build`, `tsc` for packages — all clean; API runtime smoke OK.

### Known issues (Phase 1)

- Docker Desktop absent on build machine → DB integration pending.
- Mobile deps deferred to Phase 13.

### Security considerations (Phase 1)

- `.env` gitignored; env validation rejects weak secrets; helmet/CORS/validation/throttle on; credential fields AES-256-GCM-ready.
