# Rituals — Deployment & Operations

## Environment Variables (`backend/.env.example`)
- `NODE_ENV` (`development` | `test` | `production`)
- `PORT` (default `4000`)
- `MONGODB_URI` (MongoDB connection string; replica set URI in production)
- `MONGODB_TRANSACTIONS` (`true` | `false`, enable multi-doc transactions on replica set)
- `JWT_ACCESS_SECRET` (32+ char secret)
- `JWT_REFRESH_SECRET` (32+ char secret)
- `JWT_ACCESS_TTL` (default `15m`)
- `JWT_REFRESH_TTL_DAYS` (default `7`)
- `OTP_ENCRYPTION_KEY` (32-byte hex/base64 secret for AES-256-GCM host delivery OTP storage)
- `CORS_ORIGINS` (comma-separated origins, e.g. `http://localhost:3000`)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (optional in dev; falls back to Nodemailer JSON transport when `SMTP_HOST` is empty)
- `EXPOSE_DEMO_OTP` (`true` in local dev only; MUST be `false` in production)
- `UPLOAD_DIR` (default `uploads`)
- `BCRYPT_ROUNDS` (default `12`, `4` in test for speed)

## Frontend Environment (`.env.example`)
- `VITE_API_BASE_URL` (backend URL ending in `/api/v1`; set this on the Render Static Site before its build)
- Add the exact deployed frontend origin to the backend's `CORS_ORIGINS`.
- The frontend loads active campuses and authenticated restaurant/product catalog data from the backend API.

## Initial Catalog Provisioning
- Keep the live `MONGODB_URI` in the backend service's secret environment variables, not in a checked-in example file.
- Add an active `Tenant` document before enabling registration. Add its `Restaurant` and `Product` documents using the same `tenantId`.
- Confirm `GET /api/v1/tenants` returns the active campus. After signing in, the frontend loads that tenant's catalog from `GET /api/v1/restaurants`.
- The current API has no tenant or restaurant creation route; provision those records through a trusted administrative process.

## Routes & Pilot Seed Instructions
- **Web Routes**:
  - `/` — Student workspace & Email OTP gate
  - `/restaurant-login` — Restaurant manager sign-in workspace (uses standard `POST /api/v1/auth/login-otp` + `/verify-otp` with manager credentials)
  - `/admin` — Administrator console (uses standard `POST /api/v1/auth/login-otp` + `/verify-otp` with admin credentials)
- **Seeding Pilot Data**:
  - Development/pilot environments only: run `npm run seed` inside `backend/`. It creates sample records; do not run it against production data.
- **Commands**:
  - Dev: `npm run dev`
  - Prod: `npm start`
  - Tests: `npm test`
- **Health & Monitoring**:
  - `GET /api/v1/health` checks HTTP server and Mongoose connection state.
  - Structured JSON logs include `requestId`, `tenantId`, `userId`, `durationMs`, and `statusCode`.
