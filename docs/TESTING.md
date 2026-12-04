# Rituals — Testing Strategy

## Test Runner & Environment
- **Framework**: Node.js built-in test runner (`node --test`) + `supertest` for HTTP integration tests + `mongodb-memory-server` for real Mongoose schema/index/concurrency tests.
- **Commands**: `npm test` (inside `/backend`) runs all unit and integration suites.

## Priority Test Coverage
1. **Unit Tests (`tests/unit/`)**:
   - `splitIntegerPaise`: exact integer distribution (`10000 / 3 -> [3334, 3333, 3333]`, zero, 1 participant, remainder conservation).
   - `otpCrypto`: 6-digit / 4-digit generation, hash verification, AES-256-GCM host OTP encryption/decryption.
   - Validation schemas (reject negative prices, zero qty, invalid publicId, empty meeting point).
2. **Integration & API Tests (`tests/integration/`)**:
   - **Auth & OTP**: register pending account, duplicate email/publicId rejected, valid OTP activates account + returns JWT + refresh token, wrong/expired/replayed OTP rejected, refresh rotation & logout revocation.
   - **Tenant Isolation (Negative Tests)**: College A user cannot lookup College B user, cannot follow cross-tenant user, cannot see/join College B groups, cannot access College B orders/restaurants; forged `x-tenant-id` header ignored/rejected.
   - **Follows & Groups**: self-follow rejected, duplicate follow idempotent, follower-only group invite notification created ONLY for followers, non-follower join rejected, expired deadline join rejected even before worker ticks, concurrent/duplicate join does not duplicate participant, deadline worker transitions open expired group to `closed_awaiting_host`, host-alone requires explicit `convert_solo` or `cancel`.
   - **Cart & Checkout**: price change triggers `409 PRICE_CHANGED`, inactive item blocks checkout, individual checkout idempotency key prevents duplicate orders, group confirmation creates exactly one order with frozen totals.
   - **Fulfillment, Delivery OTP & Cash**: manager cannot edit/pack another restaurant (`403`), worker auto-assigned on pack (or pending when none active), host-only OTP hidden from non-host participants, worker, and audit logs, 3 invalid OTP attempts lock order, cash status stays independent of delivery status, repeated cash confirmation is idempotent.
   - **Admin**: suspend/activate user, toggle restaurant, update extra charge (affects future orders only), resolve support issue, audit log omits OTPs.
