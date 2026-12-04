# Rituals — Deployment & Operations

## Environment Variables (`backend/.env.example`)
- `NODE_ENV` (`development` | `test` | `production`)
- `PORT` (default `4000`)
- `MONGODB_URI` (MongoDB connection string; replica set URI in production)
- `MONGODB_TRANSACTIONS` (`true` | `false`, enable multi-doc transactions on replica set)
- `JWT_ACCESS_SECRET` (32+ char secret)
- `JWT_REFRESH_SECRET` (32+ char secret)
- `ADMIN_BOOTSTRAP_TOKEN` (optional; random 32+ character token used only to create the first administrator)
- `JWT_ACCESS_TTL` (default `15m`)
- `JWT_REFRESH_TTL_DAYS` (default `7`)
- `OTP_ENCRYPTION_KEY` (32-byte hex/base64 secret for AES-256-GCM host delivery OTP storage)
- `CORS_ORIGINS` (comma-separated origins, e.g. `http://localhost:3000`)
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (optional in dev; falls back to Nodemailer JSON transport when `SMTP_HOST` is empty)
- `EXPOSE_DEMO_OTP` (`true` in local dev only; MUST be `false` in production)
- `BCRYPT_ROUNDS` (default `12`, `4` in test for speed)

## Frontend Environment (`.env.example`)
- `VITE_API_BASE_URL` (backend URL ending in `/api/v1`; set this on the Render Static Site before its build)
- Add the exact deployed frontend origin to the backend's `CORS_ORIGINS`.
- The frontend loads active campuses and authenticated restaurant/product catalog data from the backend API.
- Carts are stored per authenticated customer in MongoDB; uploaded image binaries use the `ritualsImages` GridFS bucket in the same MongoDB database. No persistent local upload directory is required.

## Initial Catalog Provisioning
- Keep the live `MONGODB_URI` in the backend service's secret environment variables, not in a checked-in example file.
- Add an active `Tenant` document before enabling registration. Add its `Restaurant` and `Product` documents using the same `tenantId`.
- Confirm `GET /api/v1/tenants` returns the active campus. After signing in, the frontend loads that tenant's catalog from `GET /api/v1/restaurants`.
- The current API has no tenant or restaurant creation route; provision those records through a trusted administrative process.

## Frontend Access & Pilot Seed Instructions
- The frontend is a single-page application. The public home page lists active restaurants and menu items without sign-in; `/login` is required to begin ordering. The home-page account selector routes students, delivery workers, restaurant managers, and administrators to their respective sign-in pages. Vercel rewrites `/login`, `/admin`, `/restaurant-login`, and `/worker-login` to its entry point.
- Public catalog reads use `GET /api/v1/restaurants/public?tenantId=<active-tenant-id>` and return only active restaurants and products for that campus. Private account, group, and order data is not exposed by this endpoint.
- To create the first administrator, generate a token with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`, set it as `ADMIN_BOOTSTRAP_TOKEN` in the backend's secret environment, then use the one-time setup form at `/admin`. The API refuses setup if any administrator already exists and uses a unique database constraint to prevent concurrent first-admin registrations.
- The new administrator verifies their email using the OTP sent by the backend, then signs in through `/admin`. Remove `ADMIN_BOOTSTRAP_TOKEN` from the backend environment after setup and redeploy; never set it as a `VITE_*` variable or commit it. The setup route is disabled after an admin record exists.
- Students can register from `/login`. New delivery workers can register from `/worker-login`, but they remain unable to sign in or access delivery operations until they verify their email and an administrator approves them in the Admin Console's Workers tab. Restaurant manager accounts must still be provisioned; `/restaurant-login` has no public registration.
- **Seeding Pilot Data**:
  - Development/pilot environments only: run `npm run seed` inside `backend/`. It creates sample records; do not run it against production data.
- **Commands**:
  - Dev: `npm run dev`
  - Prod: `npm start`
  - Tests: `npm test`
- **Health & Monitoring**:
  - `GET /api/v1/health` checks HTTP server and Mongoose connection state.
  - Structured JSON logs include `requestId`, `tenantId`, `userId`, `durationMs`, and `statusCode`.
