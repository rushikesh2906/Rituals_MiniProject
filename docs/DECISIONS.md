# Architecture Decision Log

## DEC-001
- **Decision**: Implement the backend as an Express.js (Node.js ESM) modular monolith in `/backend` using Mongoose + MongoDB with logical `tenantId` isolation.
- **Why**: Matches the PRD ("MERN web application"), Architecture PDF ("Express modular monolith", "Shared MongoDB / logical isolation"), and Master Prompt folder structure (`src/**/*.js`). Minimizes operational complexity for a pilot while keeping clear module boundaries.
- **Alternatives considered**: TypeScript rewrite in `/backend` or microservices. Rejected to avoid unnecessary build overhead and premature extraction.
- **Impact**: Fast startup, single deployable API + in-process workers, native ESM compatibility with Node 26.
- **Date**: 2026-12-04

## DEC-002
- **Decision**: Support MongoDB replica-set transactions when available, combined with atomic conditional `findOneAndUpdate` guards as the primary concurrency control.
- **Why**: Architecture requires atomic deadline closure, single order generation per group, and atomic OTP consumption. Standalone MongoDB instances (or some test setups) do not support multi-document transactions, whereas atomic conditional updates (`status: 'open', deadlineUtcMs: { $gt: now }`, `otpLocked: false, fulfillmentStatus: 'coming'`) are safe everywhere.
- **Alternatives considered**: Requiring replica set unconditionally (would crash on standalone MongoDB).
- **Impact**: Services use atomic conditional repository operations and run inside a MongoDB session/transaction when `MONGODB_TRANSACTIONS=true`.
- **Date**: 2026-12-04

## DEC-003
- **Decision**: Use short-lived JWT access tokens (15m–2h configurable) plus rotating refresh tokens persisted in `refresh_sessions`, and enforce tenant membership from the server-side user record.
- **Why**: Satisfies FR-AUTH-03/04 and Architecture Section 03 ("issue short-lived access token and rotating refresh session"). Prevents forged `tenantId` headers from crossing tenant boundaries.
- **Alternatives considered**: Stateless long-lived JWT only (cannot revoke on logout).
- **Impact**: Clients can refresh seamlessly and logout revokes the refresh chain immediately.
- **Date**: 2026-12-04

## DEC-004
- **Decision**: Protect the 4-digit delivery OTP by hashing (`deliveryOtpHash`) for verification and storing an AES-256-GCM encrypted copy (`deliveryOtpEnc`) returned ONLY in DTOs where `requestingUserId === order.hostUserId` and `fulfillmentStatus !== 'delivered'`. Never include OTP in worker, participant, manager, admin, or audit responses.
- **Why**: Frontend `OrdersOtpView.tsx` displays the host's 4-digit OTP to the host (`Reveal OTP`), while FR-FUL-05 mandates other participants, workers, admins, and logs must NEVER retrieve the OTP.
- **Alternatives considered**: Plaintext `deliveryOtp` field (risks accidental projection leak) or one-way hash only (host could not reveal OTP on reload after initial creation).
- **Impact**: Host can always retrieve their active delivery OTP securely; zero exposure to other roles or logs.
- **Date**: 2026-12-04

## DEC-005
- **Decision**: Use `extraChargePaise` split across participants via `splitIntegerPaise` (matching `src/store/ritualsStore.tsx`) and resolve host-alone closure via explicit `closed_awaiting_host` status with `convert_solo` / `cancel` actions.
- **Why**: Reconciles PRD Section 22 Open Questions #1 and #2 directly with the existing frontend implementation without inventing divergent behavior.
- **Alternatives considered**: Charging `extraChargePaise` per participant rather than splitting. Rejected because `computeGroupOrder` in `src/store/ritualsStore.tsx` explicitly splits `extraChargePaise` via `splitIntegerPaise`.
- **Impact**: 100% numeric consistency between frontend preview and backend persisted totals.
- **Date**: 2026-12-04

## DEC-006
- **Decision**: Store uploaded product and ad images in MongoDB GridFS after Multer MIME, magic-byte, and size validation.
- **Why**: Persistent media must survive redeployments and be stored alongside application data in MongoDB.
- **Alternatives considered**: Ephemeral backend disk storage and external object storage.
- **Impact**: Uploaded image bytes persist in the `ritualsImages` bucket and are retrieved through a stable API URL.
- **Date**: 2026-12-04

## DEC-008
- **Decision**: Persist each customer's editable cart in MongoDB, keyed by the authenticated tenant and user.
- **Why**: Carts should survive browser refreshes and must not be shared between accounts.
- **Alternatives considered**: Browser-only state or client-provided ownership identifiers.
- **Impact**: Authenticated customers use the `/api/v1/cart` endpoints; checkout still validates prices and availability server-side.
- **Date**: 2026-12-04

## DEC-007
- **Decision**: Provide `mongodb-memory-server` in `devDependencies` for zero-external-dependency automated integration testing, while connecting to `MONGODB_URI` in development/production.
- **Why**: Ensures full Mongoose/MongoDB query, index, uniqueness, and concurrency tests run reliably in CI and local environments without requiring system-level `mongod`.
- **Alternatives considered**: Mocking Mongoose models (fails to test real query predicates and unique indexes).
- **Impact**: High test fidelity for tenant isolation, race conditions, and schema constraints.
- **Date**: 2026-12-04
