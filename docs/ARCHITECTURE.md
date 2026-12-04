# Rituals — Backend Architecture

Derived from [Rituals_Architecture_b89d24a9.pdf](file:///c:/Users/Student/Desktop/frontEnd/public/assets/aistudio/Rituals_Architecture_b89d24a9.pdf).

## High-Level Topology
- **Client**: React SPA + Fetch API + Socket.IO client (served via Vite in dev, static `dist/` behind reverse proxy in production).
- **Backend**: Single deployable **Express.js Modular Monolith** with Socket.IO attached to the HTTP server and in-process background workers (deadline closer + durable outbox dispatcher), extractable into a separate worker process when load warrants.
- **Database**: MongoDB (Mongoose). Shared collections with logical `tenantId` isolation and compound tenant-scoped unique indexes. Replica set supported for multi-document transactions when configured, with atomic conditional updates.
- **Storage**: Local disk via Multer (`uploads/tenants/<tenantId>/...`) for MVP product and ad images (object storage path abstraction ready for production).
- **Email**: Nodemailer via SMTP (or JSON/log transport in local dev/test) driven by the durable outbox.

## Request & Data Flow
```text
Client (React / Fetch / Socket.IO)
   ↓
Express Security & Request Middleware (Helmet, CORS, Request ID, Rate Limit)
   ↓
Auth & Tenant Guard Middleware (JWT Verify → User & Active Membership Check → Reject Forged Tenant)
   ↓
RBAC & Validation Middleware (Role Guard + Zod Schema Validation)
   ↓
Controller (HTTP parsing, status codes, DTO mapping)
   ↓
Service (Business rules, state machines, integer paise split, audit & outbox emission)
   ↓
Tenant-Scoped Repository (Mandatory tenantId + ownership/assignment predicates)
   ↓
MongoDB
```

## Asynchronous Flows
1. **Group Creation → Follower Fan-out**:
   - `GroupService.createGroup` persists `GroupOrder` + `OutboxEvent (GROUP_CREATED)` + `Notification` records.
   - Outbox worker delivers `group:invite` events over Socket.IO to connected `tenant:<tenantId>:user:<userId>` rooms; disconnected clients recover via `GET /api/v1/notifications`.
2. **Deadline Closure**:
   - Scheduled `DeadlineWorker` (every 5s + startup recovery) runs conditional atomic transitions on `GroupOrder` where `status = 'open'` and `deadlineUtcMs <= now`:
     - Moves group to `closed_awaiting_host` (never silently converts host-alone groups).
     - Emits `OutboxEvent (GROUP_CLOSED)` for host notification via Socket.IO.
   - Independently, `POST /api/v1/groups/:id/join` checks `now < deadlineUtcMs` and `status === 'open'` atomically, rejecting late joins even if the worker is delayed.
3. **Email OTP Dispatch**:
   - `AuthService` writes `OtpChallenge` (hashed OTP) + `OutboxEvent (SEND_EMAIL_OTP)`.
   - Outbox worker dispatches via Nodemailer with bounded retries (`maxAttempts = 5`); failed jobs remain inspectable in MongoDB for manual replay while respecting OTP expiry.

## Multi-Tenant Isolation Rules
- Identities (`User`) are keyed by global unique `email` and tenant-scoped `publicId` (or unique `publicId`), with explicit `tenantId` membership.
- Every tenant-scoped repository method accepts `tenantId` from the verified auth context (`req.auth.tenantId`)—never from `req.body.tenantId` or unverified headers on protected routes.
- Socket.IO handshake authenticates the JWT and joins only `tenant:<tenantId>:user:<userId>`.
