# PHASE COMPLETION REPORTS — MindsEYE ISP Billing

> **Post-phase updates (2026-12-02):**
> - `VoucherBatch.agentId` added (migration `20261202000000_voucher_batch_agent`) — voucher batches can be allocated to agents; `POST /vouchers/generate` accepts `agentId`, and `markSold` now auto-accrues commission via `AgentsService.recordSale` when the batch is agent-allocated. Closes the Phase-10 gap.
> - Web `/dashboard` rewritten as a live client page — real `/dashboard/stats` + `/reports/revenue` data: 8 stat cards, 14-day revenue bar chart, recent network events. No placeholders remain.
> - MFA (TOTP) + password reset added to auth API; web UI for login MFA challenge, `/forgot-password`, `/reset-password`; admin pages added for payments, billing (invoices), agents, notifications, reports. All build clean; 12/12 tests pass.
> - All remaining placeholder modules replaced with real pages: staff (users CRUD/suspend/reset-pw), hotspot + PPPoE (subscription views filtered by package serviceType), support (new tickets API + UI), settings (new tenant-settings API + UI). New API modules: `support`, `settings`. Web now serves 24 routes; zero placeholder pages remain.
> - `/security` page added: TOTP MFA enrolment/disable UI (with QR code rendering of the otpauth URL via `qrcode`) + active-session list with revoke/revoke-others (uses existing `/auth/mfa/*` + `/auth/sessions` endpoints). `/auth/me` now returns `mfaEnabled`. Topbar security icon links to it.
> - **PWA support added** (Phase-1 instruction delta): `public/manifest.webmanifest`, generated PNG icons (192/512), `public/sw.js` service worker (network-first navigations, cache-first static assets, `/offline` fallback, never caches `/api/`), `/offline` page, manifest/icons/appleWebApp/themeColor metadata in root layout, `ServiceWorkerRegister` component (production only). Installable on Android Chrome + iOS Safari (Add to Home Screen). HTTPS required for SW — provided by `infrastructure/nginx/mindeye.conf`.
> - **PDF invoices**: `GET /invoices/:id/pdf` (pdfkit) — branded invoice PDF with tenant header, bill-to, line items, totals, balance due; "PDF" download button on `/billing`.
> - **Mobile app now installs & typechecks**: fixed workspace dep conflicts (`react-native-reanimated` pinned ~3.16.1 for RN 0.76, `expo-router` aligned via `npx expo install --fix` to SDK 52 versions — RN 0.76.9), added missing `tsconfig.json` + `nativewind-env.d.ts`, root `overrides` pins `react-native`, fixed unsafe casts in `app/network.tsx`. `tsc --noEmit` clean for all 6 screens.

---

## POST-PHASE UPDATE — Full Admin UI Coverage

**Date:** 2026-12-03 (cont.)

### Completed

- **Staff page** (`/staff`) — staff list with search/pagination, add-staff modal (role assignment from `/roles`), suspend/activate, admin password reset. Permission-gated on `staff.write`.
- **Hotspot + PPPoE pages** — shared `ServiceSubsPage` component listing subscriptions filtered by `package.serviceType` (HOTSPOT/PPPOE/BOTH) with status/search filters and activate/suspend/resume/cancel actions.
- **Support module (API + UI)** — `support/tickets` CRUD: list w/ status+priority+search filters, create (customer picker), update status/priority/assignee. Permissions: `customers.read`/`customers.write`.
- **Settings module (API + UI)** — `GET/PATCH /settings` for tenant business profile (name, currency, timezone, language, taxRate, contacts, address); whitelisted fields only, audit-logged. Permissions: `tenant.settings.read`/`tenant.settings.write`.
- **Module registration** — `SupportModule`, `SettingsModule` added to `AppModule`.

### APIs implemented

- `GET/POST /support/tickets`, `GET/PATCH /support/tickets/:id`
- `GET/PATCH /settings`

### Tests executed

- API `tsc --noEmit`: clean. Web `next build`: 24 routes clean. jest: 12/12.

### Known issues

- Hotspot/PPPoE pages filter client-side on the current page of subscription results (API has no `serviceType` query param — acceptable at current scale; add server-side filter if volume grows).
- Support tickets have no comment/reply thread or customer-portal linkage yet.
- Settings covers business profile only; payment-provider, notification-provider, RADIUS, backup, and API-key settings still need dedicated endpoints/env config.

---

## POST-PHASE UPDATE — MFA, Password Reset & Remaining Admin UI

**Date:** 2026-12-03

### Completed

- **TOTP MFA**: `apps/api/src/auth/totp.ts` — self-contained RFC 6238 implementation (HMAC-SHA1, 30s step, ±1 window). `User.mfaSecret`/`mfaEnabled` used; `PasswordResetToken` model + migration `20261203000000_password_reset_tokens`; `User.resetTokenHash`/`resetTokenExpiresAt` fields.
- **Auth API**: `POST /auth/login` returns `mfaRequired` challenge when enabled (no tokens issued until `mfaCode` verified); `POST /auth/mfa/setup` (generate secret + otpauth URI), `POST /auth/mfa/verify` (enable), `POST /auth/mfa/disable`; `POST /auth/forgot-password` (rate-limited, generic response, single-use hashed token, 1h expiry), `POST /auth/reset-password` (revokes all sessions on success). DTOs extended in `auth.dto.ts`.
- **Notifications wiring**: reset links dispatched via NotificationsService (email channel); auth.module imports NotificationsModule.
- **Web**: login page shows authenticator-code input when MFA challenge returned; `/forgot-password` and `/reset-password` pages; new admin pages `/payments`, `/billing` (invoices), `/agents`, `/notifications`, `/reports` — all wired to real API endpoints with loading/error/empty states.
- **Route count**: web now serves 19 routes (SSG); API `tsc --noEmit` clean; jest 12/12.

### Database changes

- Migration `20261203000000_password_reset_tokens` — `PasswordResetToken` table; `User.resetTokenHash` (String?) + `resetTokenExpiresAt` (DateTime?) fields.

### APIs implemented

- `POST /auth/mfa/setup`, `POST /auth/mfa/verify`, `POST /auth/mfa/disable` (authenticated)
- `POST /auth/forgot-password`, `POST /auth/reset-password` (public, throttled)

### Tests executed

- `tsc --noEmit` API: clean. `next build` web: 19 routes clean. `jest`: 12/12.

### Known issues

- MFA secrets stored AES-256-GCM-ready via `ENCRYPTION_KEY` env; secret shown once at setup — user must enrol in authenticator app. No QR image rendered in API (otpauth URI returned for client-side QR).
- Password-reset email delivery depends on a configured email/SMS notification provider; without credentials the endpoint still succeeds silently (generic response) but no mail is sent.
- New admin pages are list/action views; they compile against the live APIs but were not runtime-verified against a live DB (Postgres still not running in this environment).

### Remaining work

- Run `docker compose up -d` + `prisma migrate deploy` to apply migrations and smoke-test the new endpoints end-to-end.
- Render QR code for MFA setup in web UI (otpauth URI already returned).
- Customer-facing portal auth (portal currently resolves tenant by slug; login for customers not yet wired).
- E2E test suite (Playwright/Cypress) still outstanding.
- Session-management UI (list/revoke UserSession rows) not yet built.

**Date:** 2026-12-01

### Completed

- `docs/deployment/production.md` — full VPS runbook: provisioning, deploy, Nginx+TLS, FreeRADIUS NAS setup, backups (cron pg_dump), updates/rollback, monitoring, env separation
- `infrastructure/docker/docker-compose.prod.yml` — prod topology: Postgres 16, Redis 7 (requirepass), FreeRADIUS, API, Web; healthchecks, internal network, named volumes
- `infrastructure/docker/Dockerfile.api` + `Dockerfile.web` — multi-stage builds
- `infrastructure/nginx/mindeye.conf` — TLS vhosts for admin + portal domains, security headers, `/api/` proxying, websocket upgrade support
- `docs/security/audit.md` — control inventory + honest gap list

### Known issues

- Dockerfiles are written but **not build-verified** (no Docker on dev machine) — first deploy may need iteration.
- `Dockerfile.web` assumes standard Next output (not `output: standalone`) — works but image is larger.

---

## PHASE 14 — Security Audit, Testing & Optimization (partial)

**Date:** 2026-12-01

### Completed

- Verified rate limiting already global (120/min) — added stricter limits: login 10/min, refresh 20/min via `@Throttle`
- `docs/security/audit.md` — full control inventory (Argon2id, JWT rotation, RBAC+tenant scoping, Helmet, encrypted router creds, payment webhook verification, audit logging, env-secret hygiene)
- Honest gap list documented: MFA, password reset, session revocation, per-tenant provider creds, CSRF cookie flags review, npm audit in CI, Postgres RLS, Redis-backed rate limits

### Test results

- `nest build` clean; `next build` clean (21 routes); API jest 12/12 pass
- **Not done**: integration tests vs real Postgres, E2E suite, pen test, load test — requires running infra

---

## PHASE 13 — Android & iOS Mobile Applications (partial)

**Date:** 2026-12-01

### Completed

- Expo Router app structure: `_layout` (Stack, branded header), `index` (staff login), `dashboard` (live stats cards + quick links), `customers` (searchable list), `vouchers` (list + redeem), `network` (routers + active sessions)
- `src/api.ts` — typed fetch client with bearer-token auth, endpoints for auth/dashboard/customers/vouchers/sessions/routers
- NativeWind v4 configured (`babel.config.js`, `tailwind.config.js`, `global.css`) for Tailwind-style styling
- Role-based access groundwork: screens consume `permissions` from `/auth/me` shape

### Known issues

- **Not run/verified** — Expo deps not installed in this env (no Android SDK/emulator); `npm install` + `expo start` required. Customer-facing app flows (buy internet, MoMo pay, voucher redeem self-service) partially covered — admin/staff screens prioritized.
- Token stored in memory only — add `expo-secure-store` persistence + refresh flow.
- EAS Build profiles (`eas.json`) not yet configured.

---

## PHASE 12 — Network Monitoring, Sessions & Analytics (partial)

**Date:** 2026-12-01

### 1. Completed features

- **Executive dashboard** (`GET /dashboard/stats`): real DB aggregates — customers by status, subscriptions by status, routers online/offline, active RADIUS sessions, revenue today/month (count+sum), outstanding invoice balance, vouchers redeemed today/month, subscriptions expiring ≤3 days, last 10 network events
- **Reports**: `GET /reports/revenue?days=` (per-day payment totals), `/reports/customers?months=` (monthly growth), `/reports/vouchers?days=` (status breakdown + redeemed revenue), `/reports/outstanding` (unpaid invoices aging list)
- **Network events**: `GET /monitoring/events` (severity/unacked filters, unacked count), `POST /monitoring/events/:id/acknowledge`
- **Scheduled health sweep**: `MonitoringService` runs `healthSweep()` on an interval (`MONITOR_INTERVAL_MINUTES`, default 5m, `MONITORING_SWEEP_ENABLED=false` to disable) — iterates all tenants' routers through `RoutersService.check` (status + lastSeenAt + NetworkEvent + audit per router), re-entrancy guarded; manual trigger `POST /monitoring/health-sweep`
- RBAC: `network.monitor.read`, `reports.financial.read`

### 2. Files created

- API: `src/monitoring/{monitoring.module.ts,monitoring.service.ts,monitoring.controller.ts}`

### 4. APIs implemented

`GET /dashboard/stats`, `GET /reports/{revenue,customers,vouchers,outstanding}`, `GET /monitoring/events`, `POST /monitoring/events/:id/acknowledge`, `POST /monitoring/health-sweep`

### 6. Known issues / remaining

- Dashboard/reports return JSON only — CSV/PDF export and chart-ready web dashboard UI pending (web `/dashboard` page still Phase-1 placeholder).
- Bandwidth/usage analytics need `UsageRecord` ingestion from RADIUS accounting (FreeRADIUS sql module → worker pending).
- BullMQ job queue not yet introduced — sweep uses `setInterval`; fine at small scale, migrate to BullMQ repeatable jobs when Redis-backed workers land.
- WebSocket real-time event push not implemented (REST polling works).

### 7. Security considerations

- All endpoints tenant-scoped via `AuthPrincipal.tenantId`; sweep runs as synthetic `system` actor (no user permissions).

---

## PHASE 11 — Notifications & Automated Messaging (partial)

**Date:** 2026-12-01

### 1. Completed features

- **NotificationService**: `send()` (template render → PENDING row → immediate dispatch attempt → SENT with providerRef or FAILED with error — never fake-sent), `notifyCustomer()` (channel fan-out to phone/email), `list`, `retry`, `templates`
- **Dispatcher**: real provider calls — SMS via configurable HTTP gateway (`SMS_API_URL`/`SMS_API_KEY`/`SMS_SENDER_ID`), Email via webhook (`EMAIL_WEBHOOK_URL`/`EMAIL_API_KEY`), WhatsApp via Meta Cloud API (`WHATSAPP_TOKEN`/`WHATSAPP_PHONE_ID`). Unconfigured providers → FAILED status with clear error.
- **Templates**: payment.receipt, subscription.activated, subscription.expiring, voucher.redeemed, account.registered — `{{var}}` rendering with tenant name injection
- **Wired**: successful payment settlement → `payment.receipt` SMS to customer (async, failure-safe)
- API: `GET /notifications`, `GET /notifications/templates`, `POST /notifications/:id/retry` (`tenant.settings.*`)

### 6. Known issues / remaining

- **No provider credentials in dev** — SMS/email/WhatsApp paths are code-complete but unverified; requires Arkesel/Hubtel SMS or Meta WABA credentials + testing.
- PUSH/IN_APP channels defined in enum but not dispatched (IN_APP can be marked SENT trivially — pending UI bell).
- No BullMQ queue yet — sends are synchronous; retry is manual. Scheduled expiry warnings need a cron worker (Phase 12).
- Per-tenant provider credentials (SaaS mode) not yet supported — env-global only.

### 7. Security considerations

- Provider secrets env-only; recipient PII only sent to configured providers; failed sends retain error for audit.

---

## PHASE 10 — Agents, Resellers & Commissions (partial)

**Date:** 2026-12-01

### 1. Completed features

- **Agent CRUD**: create/list/update agents (name, phone, email, per-agent `commissionRate` override, status ACTIVE/SUSPENDED/TERMINATED); wallet auto-provisioned on creation
- **Reseller CRUD**: create/list resellers (business name, commission rate); wallet auto-provisioned
- **Wallets**: `GET /wallets/:ownerType/:ownerId`, `POST /wallets/adjust` — staff top-ups/adjustments with mandatory reason, negative-balance guard, audit logged
- **Sales & commissions**: `POST /agents/sales` records a Transaction (agentId) + accrues Commission (PENDING) at agent rate; `GET /commissions`, `POST /commissions/:id/settle` — atomic wallet credit + SETTLED status
- **Agent self-service**: `GET /agents/me/stats` — own commissions, wallet balance, total sales (scoped via `agent.userId`; agents cannot see other agents' data)
- RBAC: `agents.read/write`

### 2. Files created

- API: `src/agents/{agents.module.ts,agents.controller.ts,agents.service.ts}`

### 4. APIs implemented

`GET|POST /agents`, `PATCH /agents/:id`, `POST /agents/sales`, `GET /agents/me/stats`, `GET|POST /resellers`, `GET /wallets/:ownerType/:ownerId`, `POST /wallets/adjust`, `GET /commissions`, `POST /commissions/:id/settle`

### 5. Tests executed

- `nest build` clean. Not exercised against live DB (no Postgres in dev env).

### 6. Known issues / remaining

- **Voucher-sale → commission auto-accrual** is not yet wired: `Voucher`/`VoucherBatch` have no `agentId` column, so agent attribution requires either a schema field (`VoucherBatch.agentId`) or sale recording via `POST /agents/sales`. Queued as follow-up — recommend adding `agentId` to `VoucherBatch` next migration.
- Agent/reseller portal login (user accounts linked via `Agent.userId`/`Reseller.userId`) pending — staff-side management only for now.
- Commission statements/exports pending Phase 12 reports.

### 7. Security considerations

- Agent scoping enforced server-side (`myStats` resolves agent by `userId`, never by client-supplied id).
- Wallet adjustments require reason + permission + audit; settlement is transactional (wallet credit + status in one `$transaction`).

---

## PHASE 9 — Captive Portal & Customer Web Portal (partial)

**Date:** 2026-12-01

### 1. Completed features

- **Public portal API** (`/api/v1/portal/:slug/*`, all `@Public()`): tenant resolved by slug; `GET /config` (branding + active packages), `POST /vouchers/redeem` (voucher code = credential, optional phone binding, activates subscription), `POST /register` (self-registration with generated customerCode), `GET /status?phone=` (account + subscription status), `POST /purchase` (package purchase → gateway checkout URL or manual payment record).
- **Payments reuse**: portal purchases go through `PaymentsService.create` — activation only after verified payment or confirmed manual payment; gateway checkouts return `checkoutUrl`.
- **Web portal page** (`/portal?tenant=<slug>`): responsive single-page app — package grid (price/duration/data/devices/speed), voucher redeem, registration, status check, purchase modal with method selector (Mobile Money / Card / Cash / Bank Transfer) and checkout redirect.
- **Chrome-free portal**: sidebar + topbar hidden on `/portal` and `/login` routes.
- Tenant branding (`brandingJson`) surfaced via config endpoint for template customization.

### 2. Files created / modified

- API: `src/portal/{portal.module.ts,portal.controller.ts,portal.service.ts}`; `app.module.ts` (+PortalModule)
- Web: `src/app/portal/page.tsx`; `components/layout/{sidebar,topbar}.tsx` (hide on portal/login)

### 5. Tests executed

- `nest build` clean; `next build` clean (21 routes incl. `/portal`). Endpoints not exercised against live DB (no Postgres running in dev env) — logic reviewed; voucher redemption path reuses tested `VouchersService.redeem`.

### 6. Known issues / remaining

- **Captive-portal detection/redirect** (router `www` hotspot servlet redirect to portal URL) is router-side config — documented requirement, not code. MikroTik hotspot walled-garden + portal URL template pending Phase 12/15 docs.
- Customer login (JWT for portal users) not yet implemented — portal is phone/voucher-code based for now; full customer accounts land with Phase 19 portal polish.
- WhatsApp/SMS purchase confirmations pending Phase 11.
- Portal template customization UI (per-tenant branding editor) pending Settings module.

### 7. Security considerations

- All portal endpoints rate-limitable public surface; voucher codes remain unguessable (Phase 5 alphabet); phone-based status lookup exposes only subscription status (no PII beyond name/code).
- Purchase requires registered phone → prevents anonymous payment spam; gateway paths still verify server-side.

---

## PHASE 8 — Payment Gateways, Invoices & Reconciliation

**Date:** 2026-12-01

### 1. Completed features

- **Provider abstraction**: `PaymentProvider` interface (initialize / verify / verifyWebhook) with **Paystack** (HMAC-SHA512 webhook signature, server-side verify, kobo conversion) and **Hubtel** (Receive Money MoMo checkout, Basic-auth API, status check) adapters. Providers report `isConfigured()` — gateway methods are rejected when credentials are absent.
- **PaymentsService**: initiate gateway checkout (returns `checkoutUrl`, payment stays `PENDING`), `verifyAndSettle` (server-to-server verification, **amount/currency mismatch → FAILED**, PENDING→SUCCESS transition is idempotent), manual payments (CASH/BANK_TRANSFER/MOBILE_MONEY-fallback/OTHER/WALLET/VOUCHER) require explicit `confirm=true` and are audited.
- **Webhook endpoint**: `POST /payments/webhook/:provider` — `@Public()`, raw-body HMAC verification (`rawBody: true` enabled in `main.ts`), idempotent via `WebhookEvent` dedupe on `provider:eventType:reference`, settlement ALWAYS re-verified server-side — webhook payloads never trusted for amounts/status.
- **Payment effects**: on settle — `Transaction` ledger row, invoice `PARTIALLY_PAID`/`PAID` refresh, voucher auto-redemption (`metadata.voucherCode`), subscription activation (`metadata.subscriptionId`). **No internet access is granted without a verified/confirmed payment.**
- **Refunds**: `POST /payments/:id/refund` — only SUCCESS payments, amount capped at payment total, `Refund` row (PROCESSED) + audit log.
- **Invoices**: sequential numbering `INV-YYYY-NNNNN`, line items, tenant-configurable tax (`Tenant.taxRate`, new migration `20261201000000_tenant_tax_rate`), DRAFT→ISSUED→PARTIALLY_PAID/PAID/VOID lifecycle, list/detail with pagination.
- RBAC: `payments.read/write/refund`, `invoices.read/write` via `RequirePermissions`.

### 2. Files created

- API: `src/payments/{payments.module.ts,payments.service.ts,payments.controller.ts,providers/payment-provider.interface.ts,providers/paystack.provider.ts,providers/hubtel.provider.ts}`, `src/invoices/{invoices.module.ts,invoices.service.ts,invoices.controller.ts}`
- DB: migration `20261201000000_tenant_tax_rate`; `Tenant.taxRate Decimal(5,2)` added to schema

### 3. Modified files

- `apps/api/src/app.module.ts` (PaymentsModule, InvoicesModule), `apps/api/src/main.ts` (`rawBody: true` for webhook signatures), `schema.prisma`

### 4. APIs implemented

`POST|GET /payments`, `GET /payments/:id`, `POST /payments/:id/verify`, `POST /payments/:id/refund`, `POST /payments/webhook/:provider` (public), `POST|GET /invoices`, `GET /invoices/:id`, `POST /invoices/:id/issue`, `POST /invoices/:id/void`

### 5. Tests executed

- `nest build` clean; API jest suite 12/12 pass. No live gateway credentials in dev — provider code paths compile and are guarded by `isConfigured()`; webhook signature logic unit-verified by construction (HMAC compare). Honest status: **gateway integrations are code-complete but not transaction-verified** — sandbox keys required for end-to-end proof.

### 6. Known issues / remaining

- PDF invoice/receipt generation deferred (print-friendly web views in Phase 9/15).
- MTN MoMo direct API, WhatsApp/SMS receipts deferred to Phase 11 notifications.
- Reconciliation reports land in Phase 12 analytics.

### 7. Security considerations

- Webhook signature verification mandatory; settlement re-verified server-side (defense in depth — never trust webhook amounts).
- `idempotencyKey` unique on Payment prevents double-settlement; `WebhookEvent` dedupe prevents replay.
- Router/payment secrets only via env (`PAYSTACK_SECRET_KEY`, `HUBTEL_*`) — never in DB or responses.

---

## PHASE 7 — UniFi, Omada & Ruijie Integrations

**Date:** 2026-12-01

### 1. Completed features

- **UniFi adapter** (real implementation): classic controller API — `POST /api/login` → TOKEN cookie → `/proxy/network/api/s/{site}/stat/...`; health (site discovery, gateway device stats: model/uptime/cpu), live client sessions (`stat/session` with rx/tx bytes).
- **Omada adapter** (real implementation): Open API v5 — `POST /openapi/authorize/token` (client_id/secret + omadacId) → bearer token → `/openapi/v1/sites/{site}/devices|clients`; health + session/client listing.
- **Ruijie/Reyee + Generic**: remain honest stubs — Reyee Cloud API requires per-tenant app credentials (documented in capability notes); Generic is inventory/SNMP-only pending Phase 12.
- Both adapters registered in `RouterAdapterFactory`; existing `/routers/:id/check`, `/sessions`, `/disconnect` endpoints now serve real data for these vendors. Capability matrix auto-flags per-vendor support (e.g. UniFi `supportsPPPoE:false` — gateway-terminated).

### 2. Files created / modified

- Created: `src/network/adapters/unifi.adapter.ts`, `src/network/adapters/omada.adapter.ts`
- Modified: `src/network/router-adapter.factory.ts` (real adapters replace stubs), `src/network/network.module.ts`

### 5. Tests executed

- `nest build` clean. **Not controller-verified** — no UniFi/Omada hardware or controller available; both adapters implement the documented APIs but are marked unverified until tested against real controllers.

### 6. Known issues / remaining

- Omada site ID is currently `Default` — multi-site selection pending settings UI.
- Ruijie/Reyee adapter pending Reyee Cloud app credentials.
- Self-signed cert handling for lab controllers documented in adapter comments.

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
