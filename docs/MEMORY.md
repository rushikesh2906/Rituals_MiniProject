# PROJECT MEMORY

## Current State
- Complete backend implementation is in place under `backend/src`.
- Phase: verification and maintenance complete for the MVP P0/P1 scope.

## Completed
- Auth: registration, email OTP, refresh rotation, logout, tenant switching.
- Social graph, catalog, uploads, groups, checkout, fulfillment, cash, issues, and admin modules.
- Fixed Mongoose/Mongo compatibility issues in atomic queries used by OTP, account activation, groups, cash, catalog, and outbox.
- Full backend test suite passes: 11 tests, 0 failures.

## In Progress
- None.

## Important Decisions
- Test-only rate limiters bypass limits when `NODE_ENV=test`; production limits remain enabled.
- Deadline and numeric operator checks are split between application checks and atomic repository updates where Mongoose casting is incompatible.
- Native MongoDB collection updates are used for specific atomic operations with operator predicates.

## Important Constraints
- Integer paise for money.
- UTC epoch milliseconds for timestamps.
- Tenant isolation derived from authenticated user context.
- Delivery OTP and secrets must never enter logs or audit events.

## Known Issues
- MongoMemoryServer reports a requested MongoDB 7/system MongoDB 4.4 version note, but tests pass with the cached system binary.

## Next Actions
- Run frontend/backend integration against a real environment if needed.
- Update deployment environment variables and seed production MongoDB.

## Important Files
- `backend/src/app.js`: application bootstrap.
- `backend/src/routes/index.js`: API route registration.
- `backend/src/services/`: business logic.
- `backend/src/repositories/`: database access.
- `backend/tests/integration/`: API integration coverage.
