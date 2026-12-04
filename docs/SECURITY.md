# Rituals — Security Policy

## Authentication & Sessions
- **Password Hashing**: `bcryptjs` with cost factor `12` (`BCRYPT_ROUNDS`). Never returned in any query (`select: false`) or response.
- **Email OTP**: 6-digit CSPRNG code (`crypto.randomInt(100000, 1000000)`), stored hashed, 5-minute TTL, single-use atomic consumption.
- **JWT**:
  - Access token: short-lived (`15m` default, configurable via `JWT_ACCESS_TTL`), signed with `JWT_ACCESS_SECRET`, containing `{ sub, role, tenantId, jti }`.
  - Refresh token: rotating opaque/JWT token (`7d` default) stored hashed in `refresh_sessions`; reuse of a revoked refresh token revokes the user's active session chain.

## Authorization
- **Deny by Default**: Every non-public endpoint requires `authenticate` middleware.
- **RBAC**: `requireRole(...roles)` enforces role boundaries (`customer`, `manager`, `worker`, `admin`).
- **Tenant & Object Ownership**:
  - Client-supplied `userId`, `role`, `tenantId`, or `restaurantId` are NEVER trusted for authorization.
  - All repository queries include mandatory `tenantId` predicates.
  - Cross-tenant or non-owner access is denied (`403` or `404`) and audited.

## Input & Transport Security
- **Headers**: `helmet()` enabled (CSP, X-Content-Type-Options, X-Frame-Options, Referrer-Policy).
- **CORS**: Explicit allowlist via `CORS_ORIGINS`.
- **Rate Limiting**:
  - Global API limiter (`120 req/min` per IP).
  - Strict auth/OTP limiter (`10 req/15min` per IP/email) on `/auth/register`, `/auth/login-otp`, `/auth/verify-otp`.
  - Strict delivery OTP verification cap (3 invalid attempts per order locks handover).
- **Injection Prevention**: Strict `zod` schema validation on `body`, `params`, and `query`; Mongoose `sanitizeFilter` / explicit string coercion to prevent NoSQL `$gt`/`$ne` operator injection.

## File Upload Security
- **Multer Local Disk**: Max 2 MB per file; allowlist MIME types (`image/jpeg`, `image/png`, `image/webp`) verified against file magic bytes (`FFD8FF`, `89504E47`, `52494646...57454250`); randomized UUID filenames; incomplete/invalid uploads removed immediately.

## Sensitive Data & Logging
- **Never log or return**: `password`, `passwordHash`, `JWT_*_SECRET`, `SMTP_PASS`, email OTP codes, delivery OTP codes (except encrypted-for-host reveal endpoint), or refresh tokens.
- **Errors**: Stack traces and internal DB errors are never sent in production responses.
