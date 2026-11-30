# Architecture Overview

## High-level

```
┌─────────────┐   ┌──────────────┐   ┌───────────────────┐
│  Web Admin  │   │ Customer Web │   │  Mobile (Expo)    │
│  (Next.js)  │   │   Portal     │   │  Android / iOS    │
└──────┬──────┘   └──────┬───────┘   └─────────┬─────────┘
       │                 │                     │
       └────────────┬────┴─────────────────────┘
                    │ HTTPS / REST + WS
             ┌──────▼───────┐
             │  NestJS API  │  auth, RBAC, tenant isolation
             └──┬───┬───┬───┘
        ┌────────┘   │   └─────────┐
   ┌────▼────┐  ┌────▼────┐  ┌─────▼──────┐
   │Postgres │  │  Redis  │  │ Router/    │
   │Prisma   │  │BullMQ   │  │ RADIUS     │
   └─────────┘  └─────────┘  └────────────┘
```

## Multi-tenancy

Every tenant-scoped table carries `tenantId`. The API resolves the tenant
from the authenticated principal (staff session or customer/agent token);
queries are always scoped. Super admins may pass `X-Tenant-Id` to act within
a tenant context. Cross-tenant access is denied at the service layer and
enforced by Prisma query filters — never by frontend hiding alone.

## AuthN / AuthZ

- Argon2id password hashing (`@node-rs/argon2`).
- JWT access token (short-lived) + rotating refresh token stored hashed in
  `UserSession`.
- RBAC via `Role` → `RolePermission` → `Permission`; canonical permission
  keys live in `packages/shared/src/permissions.ts`.
- MFA (TOTP) fields reserved on `User` — enforced in Phase 2.

## Network integration

Vendor adapters behind a common `RouterAdapter` interface
(`packages`/`apps/api/src/network/adapters/`):

| Manufacturer | Adapter | Protocol |
|---|---|---|
| MikroTik | RouterOS API | TCP API (8728/8729) or REST |
| Ubiquiti UniFi | UniFi controller API | HTTPS |
| TP-Link Omada | Omada controller API | HTTPS |
| Ruijie/Reyee | Cloud/API | HTTPS |
| Generic | SNMP / ping | — |

RADIUS auth/acct flows through FreeRADIUS (SQL-backed) with interim-update
accounting reconciled idempotently into `RadiusSession`/`RadiusAccounting`.

## Billing safety rules

- Internet access activates **only** after verified payment (gateway webhook
  signature + server-side verification) or authorized manual confirmation.
- Payment processing is idempotent via `Payment.idempotencyKey` and
  `WebhookEvent` dedupe.
- Voucher codes are cryptographically random (`VOUCHER_ALPHABET`), stored
  with a SHA-256 lookup hash, single-redemption enforced.

## Data protection

- Router credentials: AES-256-GCM encrypted (`CREDENTIAL_ENCRYPTION_KEY`),
  never returned by read APIs.
- PII (Ghana Card / ID numbers) encrypted at the application layer.
- All mutations write `AuditLog` rows.
