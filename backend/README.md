# Rituals Backend API

Express.js + MongoDB modular monolith backend for **Rituals** (college-focused follower group shopping).

## Tech Stack
- Node.js (ESM) + Express.js
- MongoDB + Mongoose (logical multi-tenant isolation via `tenantId`)
- Socket.IO (real-time invitations & order status updates)
- Nodemailer (SMTP Email OTP with durable outbox)
- Multer (tenant-scoped local disk image uploads)
- `bcryptjs`, `jsonwebtoken`, `zod`, `helmet`, `cors`, `express-rate-limit`

## Requirements
- Node.js 20+
- MongoDB 6+ (replica set recommended when `MONGODB_TRANSACTIONS=true`)

## Installation & Setup
```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env` with your `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `OTP_ENCRYPTION_KEY`, and SMTP credentials.
To register the first administrator, generate a token with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`, temporarily set it as `ADMIN_BOOTSTRAP_TOKEN` in the backend environment, and use the one-time setup form at `/admin`. Remove the token after registration. The backend disables bootstrap once an admin account exists; the token must never be exposed in frontend configuration.

## Seeding Pilot Data
```bash
# Optionally provide SEED_DEFAULT_PASSWORD in env; otherwise a random local password is generated and printed once
npm run seed
```
The frontend is a single-page application. `/admin`, `/restaurant-login`, and `/worker-login` are rewritten to the SPA entry by the root `vercel.json` and show role-specific sign-in forms. Students register at `/login`. Delivery workers may register at `/worker-login`, but an administrator must approve their verified account before it can access delivery operations. Restaurant manager accounts must still be provisioned.
The home page publicly displays active campus restaurants and menu items; visitors must sign in at `/login` before ordering. Public catalog requests are tenant-scoped through `GET /api/v1/restaurants/public?tenantId=<active-tenant-id>`.

Never commit `.env` or real passwords.

## Running Locally
```bash
npm run dev     # watch mode
npm start       # production mode
```

## Testing
```bash
npm test
```
Tests run against an in-memory MongoDB instance (`mongodb-memory-server`) and cover unit logic, authentication/OTP, RBAC, tenant isolation, group deadlines, integer-paise fee splitting, idempotency, delivery OTP lockout, and cash tracking.

## Documentation
Full architecture, API contract, database schema, security policy, and decisions live in [../docs/](file:///c:/Users/Student/Desktop/frontEnd/docs/CONTEXT.md).
