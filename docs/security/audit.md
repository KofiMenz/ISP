# Security audit notes — MindsEYE ISP Billing

## Implemented controls

| Area | Control |
|---|---|
| Passwords | Argon2id hashing (`@node-rs/argon2`), never stored/returned plaintext |
| Sessions | JWT access (short-lived) + rotating refresh token in HttpOnly cookie; session rows tracked |
| Authorization | RBAC via `RequirePermissions` + global `PermissionsGuard`; tenant scoping enforced server-side (`AuthPrincipal.tenantId`) |
| Rate limiting | `@nestjs/throttler` global 120 req/min; auth login 10/min, refresh 20/min |
| Headers | Helmet (CSP-ready, HSTS in prod via Nginx), CORS allowlist |
| Input | Global `ValidationPipe` (whitelist + forbidNonWhitelisted + transform) |
| SQLi/XSS | Prisma parameterized queries; React escaping; no `dangerouslySetInnerHTML` on user data |
| Router creds | AES-256-GCM at rest (`EncryptionService`); never serialized to clients; decrypted only inside adapter calls |
| Payments | Server-side verify only; webhook HMAC signature (Paystack SHA-512); idempotency keys; amount/currency mismatch → FAILED; no access grant without verified payment |
| Webhooks | `@Public()` but signature-verified + idempotent (`WebhookEvent` dedupe) |
| Audit | `AuditLog` on auth, customer, payment, voucher, router, agent, wallet actions |
| Secrets | `.env` gitignored; `.env.example` has placeholders only; env validation at boot (`validateEnv`) |

## Known gaps / TODO before production

- [ ] MFA for staff accounts (TOTP) — schema fields not yet added
- [ ] Password reset flow (email/SMS token) — not implemented
- [ ] Session revocation list / forced logout — refresh rotation exists, no admin revoke endpoint
- [ ] Per-tenant payment/notification provider credentials (currently env-global)
- [ ] CSRF: cookie-based refresh needs SameSite=Strict + origin check (verify cookie flags in `auth.service`)
- [ ] Dependency audit (`npm audit`) not yet run in CI
- [ ] PostgreSQL RLS as defense-in-depth for tenant isolation (app-level scoping is primary)
- [ ] Rate limits are in-memory — move to Redis store for multi-instance deploys

## Verification status

- Automated tests: 12/12 unit tests pass (crypto, config, voucher codes)
- NOT yet done: integration tests against real Postgres, E2E tests, penetration test, load test
