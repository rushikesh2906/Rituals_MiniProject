# Rituals — Project Context

## Overview
- **Project Name**: Rituals
- **Purpose**: College-focused group shopping web application enabling students to coordinate individual or follower-only group food orders with a single campus meeting point, shared delivery fees split in integer paise, restaurant packing, delivery worker handover via host-only OTP, and offline cash tracking.
- **Target Users**: College students (hosts & followers), restaurant managers, delivery workers, and campus/platform administrators.

## Core Modules
1. **Identity & Auth**: Registration, bcrypt password hashing, 6-digit email OTP verification, short-lived JWT access tokens, rotating refresh sessions, and tenant membership resolution.
2. **Profiles & Social Graph**: Unique `@publicId` lookup (without exposing private email) and tenant-scoped directed follow/unfollow graph.
3. **Catalog & Cart Validation**: Tenant-scoped restaurants & menu products, manager catalog CRUD with MongoDB GridFS image uploads, MongoDB-persisted customer carts, and server-side checkout price/availability validation.
4. **Group Ordering & Deadlines**: Host-created groups with free-text campus meeting point and UTC deadline, follower-only invitation fan-out, atomic deadline-enforced joins, background deadline closure worker with restart recovery, host-alone confirmation flow, and integer-paise fee splitting.
5. **Orders & Offline Cash**: Idempotent individual and group order confirmation, frozen line-item & charge snapshots, and separate offline cash ledger (`due`, `recorded`, `disputed`).
6. **Fulfillment & Delivery OTP**: Restaurant consolidated order view, `confirmed -> packed -> assigned -> coming -> delivered` state machine, single active worker assignment, host-only 4-digit delivery OTP with 3-attempt lockout.
7. **Notifications & Outbox**: Durable MongoDB outbox for SMTP email OTPs and Socket.IO live invitations/status updates, plus persistent notification inbox.
8. **Admin, Issues & Audit**: Account/restaurant/worker activation, campus extra charges (future orders only), campus ad banner management, support issue resolution, and append-only audit trail (never logging OTPs/secrets).

## Technology Stack
- **Runtime**: Node.js (ESM) + Express.js modular monolith
- **Database**: MongoDB (Mongoose ODM; replica set recommended for multi-document transactions, with atomic conditional fallback)
- **Realtime**: Socket.IO (tenant- and user-scoped rooms)
- **Email**: Nodemailer (SMTP; console/JSON transport fallback in local dev/test)
- **Media & Cart Storage**: MongoDB (Mongoose) for customer carts and GridFS image binaries; Multer validates uploads in memory before persistence.
- **Auth & Security**: `bcryptjs`, `jsonwebtoken`, `helmet`, `cors`, `express-rate-limit`, `zod`

## Architecture & Isolation
- **Pattern**: Modular monolith (`Routes -> Middleware -> Controllers -> Services -> Repositories -> MongoDB`).
- **Multi-Tenancy**: Logical isolation via `tenantId` (college campus boundary) across all tenant-scoped collections, repository predicates, Socket.IO rooms, and upload paths. Forged client `tenantId` headers/body overrides are rejected; tenant context is derived from verified JWT + membership.
- **Authorization**: Deny-by-default RBAC (`customer`, `manager`, `worker`, `admin`) plus strict object-level ownership/assignment checks.

## Current Status & Constraints
- **Phase**: Backend implementation (MVP P0 + P1 issue reporting).
- **Explicit Non-Goals (PRD)**: No live GPS/location tracking, no 200m distance filtering, no online payment gateways, no subscriptions, no SMS/paid push providers, no multi-address group delivery.
- **Currency & Time**: All monetary values stored as integer paise (`INR`); timestamps stored in UTC milliseconds (`*Ms`) and formatted as IST on the frontend.
