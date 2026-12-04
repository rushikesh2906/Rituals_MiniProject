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

## Development Pilot Data
```bash
# Development/test use only. This creates sample accounts and catalog data.
npm run seed
```

The seeder creates pilot users with the same password. Set `SEED_DEFAULT_PASSWORD` before the first run, or capture the randomly generated password printed by the command. Do not run this seeder against production data. See [ROLE_ACCESS.txt](./ROLE_ACCESS.txt) for the current admin credentials setup and registration limitations.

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
