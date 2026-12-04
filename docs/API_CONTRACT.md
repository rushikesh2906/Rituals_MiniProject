# Rituals — API Contract (`/api/v1`)

JSON endpoints return JSON; image retrieval returns the stored image bytes. Protected endpoints require `Authorization: Bearer <accessToken>`.
Error responses follow `ERROR_HANDLING.md`.

## Health & Bootstrap
- `GET /api/v1/health` (Public) → `200 { success: true, status: "ok", db: "connected" | "disconnected", timestampMs }`
- `GET /api/v1/tenants` (Public) → `200 { success: true, data: Tenant[] }`

## Authentication (`/api/v1/auth`)
- `POST /api/v1/auth/register` (Public, rate-limited)
  - Body: `{ name, email, publicId, password, tenantId }`
  - `201 { success: true, data: { pendingUserId, expiresAtMs, demoOtp? } }` (`demoOtp` only when `EXPOSE_DEMO_OTP=true`)
  - Errors: `409` duplicate email/publicId, `400` validation/invalid tenant
- `POST /api/v1/auth/login-otp` (Public, rate-limited)
  - Body: `{ email, password }`
  - `200 { success: true, data: { userId, expiresAtMs, demoOtp? } }`
  - Errors: `401` bad credentials, `403` suspended account
- `POST /api/v1/auth/resend-otp` (Public, rate-limited)
  - Body: `{ email }` → `200 { success: true, data: { userId, expiresAtMs, demoOtp? } }`
- `POST /api/v1/auth/verify-otp` (Public, rate-limited)
  - Body: `{ userId, otp }`
  - `200 { success: true, data: { accessToken, refreshToken, jwtExpiresAtMs, user, tenant } }`
  - Errors: `400/401` expired, incorrect, or replayed OTP; `403` suspended
- `POST /api/v1/auth/refresh` (Public)
  - Body: `{ refreshToken }`
  - `200 { success: true, data: { accessToken, refreshToken, jwtExpiresAtMs } }`
  - Errors: `401` revoked, reused, or expired refresh session
- `POST /api/v1/auth/logout` (Auth)
  - Body: `{ refreshToken? }` → `200 { success: true }` (revokes current session/refresh chain)
- `GET /api/v1/auth/me` (Auth) → `200 { success: true, data: { user, tenant } }`
- `POST /api/v1/auth/switch-tenant` (Auth)
  - Body: `{ tenantId }`
  - Validates user membership in target tenant → `200 { success: true, data: { accessToken, refreshToken, jwtExpiresAtMs, user, tenant } }` or `403`

## Profiles & Social Graph (`/api/v1/users`, `/api/v1/follows`)
- `GET /api/v1/users/lookup?publicId=@handle` (Auth: customer+)
  - Exact case-insensitive match within caller's `tenantId`.
  - `200 { success: true, data: { id, publicId, name, initials, tenantId } | null }` (never returns `email` or `passwordHash`)
- `GET /api/v1/follows` (Auth) → `200 { success: true, data: { following: PublicProfile[], edges: FollowEdge[] } }`
- `POST /api/v1/follows` (Auth: customer)
  - Body: `{ targetUserId }`
  - Rejects self-follow (`400`) and cross-tenant (`404`); idempotent → `201 { success: true, data: FollowEdge }`
- `DELETE /api/v1/follows/:targetUserId` (Auth: customer) → `200 { success: true }`

## Catalog & Media (`/api/v1/restaurants`, `/api/v1/manager`, `/api/v1/uploads`)
- `GET /api/v1/restaurants` (Auth) → `200 { success: true, data: { restaurants: Restaurant[], products: Product[], extraChargePaise: number, activeAd: CampusAd | null } }`
- `GET /api/v1/restaurants/:id` (Auth) → `200 { success: true, data: { restaurant, products } }` or `404`
- `POST /api/v1/manager/products` (Auth: `manager`)
  - Body: `{ restaurantId?, name, description?, pricePaise, imageUrl? }` (server enforces `currentUser.restaurantId`)
  - `201 { success: true, data: Product }`
- `PATCH /api/v1/manager/products/:id` (Auth: `manager`)
  - Body: `{ name?, description?, pricePaise?, active?, imageUrl? }`
  - `200 { success: true, data: Product }` or `403` if another restaurant
- `POST /api/v1/uploads/image` (Auth: `manager` | `admin`, `multipart/form-data`, field `image`)
  - `201 { success: true, data: { imageUrl, filename, size } }`
- `GET /api/v1/uploads/:id` (Public) → stored image bytes from MongoDB GridFS, with the original content type.

## Customer Cart (`/api/v1/cart`)
- `GET /api/v1/cart` (Auth: `customer`) → the caller's saved cart, or an empty cart.
- `PUT /api/v1/cart` (Auth: `customer`)
  - Body: `{ restaurantId, mode, groupId?, meetingPoint, items, lastValidatedPriceSnapshot }`
  - Saves by authenticated tenant and user; client-supplied ownership identifiers are ignored.

## Groups (`/api/v1/groups`)
- `GET /api/v1/groups` (Auth: `customer`) → `200 { success: true, data: GroupOrder[] }` (eligible follower groups + hosted/joined groups in tenant)
- `POST /api/v1/groups` (Auth: `customer`)
  - Body: `{ restaurantId, meetingPoint, deadlineMins, initialItems?: [{ productId, qty }] }`
  - `201 { success: true, data: GroupOrder }`
- `POST /api/v1/groups/:id/join` (Auth: `customer`)
  - Body: `{ items: [{ productId, qty }] }`
  - Atomic server deadline & follower check; idempotent participant upsert → `200 { success: true, data: GroupOrder }`
- `POST /api/v1/groups/:id/resolve` (Auth: `customer`, host only)
  - Body: `{ action: "convert_solo" | "cancel" }`
  - `200 { success: true, data: { group, order? } }`
- `POST /api/v1/groups/:id/confirm` (Auth: `customer`, host only)
  - Freezes items, prices, extra charges; integer-paise fee split → `201 { success: true, data: Order }`

## Cart Validation & Orders (`/api/v1/orders`)
- `POST /api/v1/orders/validate-cart` (Auth: `customer`)
  - Body: `{ restaurantId, items: [{ productId, unitPricePaise, qty }] }`
  - `200 { success: true, data: { valid, priceChanges, unavailableItems, currentProducts } }`
- `POST /api/v1/orders/individual` (Auth: `customer`)
  - Body: `{ restaurantId, meetingPoint, items: [{ productId, qty, expectedPricePaise? }], idempotencyKey }`
  - `201 { success: true, data: Order }` (or `200` on idempotent replay; `409` on price/stock mismatch)
- `GET /api/v1/orders` (Auth: `customer`)
  - Returns customer's own orders (`hostUserId === me` or participant). Host receives `deliveryOtp`; non-host participants receive only their own `OrderParticipantSnapshot` and `deliveryOtp: undefined`.
- `GET /api/v1/orders/:id` (Auth: `customer`) → `200 { success: true, data: Order }` (scoped to own participant/host)

## Fulfillment & Cash (`/api/v1/manager`, `/api/v1/worker`)
- `GET /api/v1/manager/orders` (Auth: `manager`) → `200 { success: true, data: Order[] }` (includes `consolidatedItems` sum; no `deliveryOtp`)
- `POST /api/v1/manager/orders/:id/pack` (Auth: `manager`) → `200 { success: true, data: Order }` (`confirmed -> assigned` or `packed`)
- `GET /api/v1/worker/orders` (Auth: `worker`) → `200 { success: true, data: Order[] }` (assigned to caller; no `deliveryOtp`)
- `POST /api/v1/worker/orders/:id/coming` (Auth: `worker`) → `200 { success: true, data: Order }` (`assigned -> coming`)
- `POST /api/v1/worker/orders/:id/verify-otp` (Auth: `worker`)
  - Body: `{ otp }`
  - Atomic OTP verify (`coming -> delivered`); max 3 attempts → `200 { success: true, data: Order }`
- `POST /api/v1/worker/orders/:id/cash` (Auth: `worker` | `admin`)
  - Body: `{ status: "recorded" | "disputed", amountPaise }`
  - `200 { success: true, data: Order }`

## Notifications & Support Issues (`/api/v1/notifications`, `/api/v1/issues`)
- `GET /api/v1/notifications` (Auth) → `200 { success: true, data: AppNotification[] }`
- `POST /api/v1/notifications/read` (Auth) → `200 { success: true }`
- `POST /api/v1/issues` (Auth: `customer`)
  - Body: `{ orderCode, description }` → `201 { success: true, data: SupportIssue }`

## Administration (`/api/v1/admin`, Auth: `admin`)
- `GET /api/v1/admin/overview` → `{ users, restaurants, pendingOrders, extraChargePaise, ads, issues, auditEvents }`
- `PATCH /api/v1/admin/users/:id/status` → toggles or sets `'active' | 'suspended'`
- `PATCH /api/v1/admin/restaurants/:id/active` → toggles or sets `active`
- `POST /api/v1/admin/orders/:id/retry-assignment` → assigns active tenant worker to `packed` order
- `PUT /api/v1/admin/charges` → `{ extraChargePaise }` (non-negative integer; future orders only)
- `PATCH /api/v1/admin/ads/:id` → `{ kicker?, headline?, body?, ctaLabel?, imageUrl?, active? }`
- `PATCH /api/v1/admin/issues/:id/resolve` → marks support issue resolved
- `GET /api/v1/admin/audit` → paginated tenant audit trail (OTPs/secrets excluded)
