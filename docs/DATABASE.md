# Rituals — Database Schema & Data Model

Derived from PRD Section 14, Architecture Sections 02 & 04, and `src/types/rituals.ts`.
All timestamps are stored as UTC epoch milliseconds (`Number`) or `Date`, and all money values are stored as integer **paise** (`Number`).

## Collections

### 1. `tenants`
- `_id` / `id` (String, unique slug, e.g., `north-campus`, `south-eng`)
- `name` (String, required)
- `shortName` (String, required)
- `active` (Boolean, default `true`)

### 2. `users`
- `id` (String, unique, e.g. `u-aarav` or UUID)
- `publicId` (String, required, lowercase `@handle`) — unique index `{ tenantId: 1, publicId: 1 }` and global lookup protection
- `name` (String, required)
- `initials` (String, required)
- `email` (String, required, lowercase, unique)
- `passwordHash` (String, required, `select: false`)
- `role` (`'customer' | 'manager' | 'worker' | 'admin'`, required)
- `tenantId` (String, required, indexed)
- `status` (`'active' | 'suspended' | 'pending'`, default `'pending'`)
- `emailVerified` (Boolean, default `false`)
- `restaurantId` (String, optional — required for `manager`)
- **Indexes**: `{ email: 1 }` unique; `{ tenantId: 1, publicId: 1 }` unique; `{ tenantId: 1, role: 1, status: 1 }`.

### 3. `otp_challenges`
- `userId` (String, required, indexed)
- `tenantId` (String, required)
- `email` (String, required)
- `purpose` (`'register' | 'login'`, required)
- `codeHash` (String, required — SHA-256/bcrypt hash, never plaintext)
- `expiresAtMs` (Number, required)
- `used` (Boolean, default `false`)
- `attempts` (Number, default `0`)
- `createdAtMs` (Number, required)
- **Indexes**: `{ userId: 1, used: 1, createdAtMs: -1 }`.

### 4. `refresh_sessions`
- `jti` (String, unique, required)
- `userId` (String, required, indexed)
- `tenantId` (String, required)
- `tokenHash` (String, required)
- `revoked` (Boolean, default `false`)
- `replacedByJti` (String, optional)
- `expiresAtMs` (Number, required)
- **Indexes**: `{ jti: 1 }` unique; `{ userId: 1, revoked: 1 }`.

### 5. `follow_edges`
- `id` (String, unique)
- `tenantId` (String, required)
- `followerId` (String, required)
- `followingId` (String, required)
- **Indexes**: `{ tenantId: 1, followerId: 1, followingId: 1 }` unique; `{ tenantId: 1, followingId: 1 }`.

### 6. `restaurants`
- `id` (String, unique)
- `tenantId` (String, required, indexed)
- `name` (String, required)
- `cuisineSummary` (String, required)
- `etaLabel` (String, required)
- `deliveryFeePaise` (Number, integer >= 0)
- `imageUrl` (String, required)
- `categories` (`Array<'snacks' | 'meals'>`)
- `active` (Boolean, default `true`)
- **Indexes**: `{ tenantId: 1, active: 1 }`.

### 7. `products`
- `id` (String, unique)
- `restaurantId` (String, required, indexed)
- `tenantId` (String, required)
- `name` (String, required)
- `description` (String, required)
- `pricePaise` (Number, integer > 0)
- `imageUrl` (String, optional)
- `active` (Boolean, default `true`)
- **Indexes**: `{ tenantId: 1, restaurantId: 1, active: 1 }`.

### 8. `group_orders`
- `id` (String, unique)
- `tenantId` (String, required)
- `hostUserId` (String, required)
- `restaurantId` (String, required)
- `title` (String, required)
- `meetingPoint` (String, required)
- `deadlineUtcMs` (Number, required)
- `status` (`'open' | 'closed_awaiting_host' | 'confirmed' | 'cancelled'`, default `'open'`)
- `participants` (Array of `{ userId, joinedAtMs, items: [{ productId, name, unitPricePaise, qty }] }`)
- **Indexes**: `{ status: 1, deadlineUtcMs: 1 }`; `{ tenantId: 1, hostUserId: 1 }`; `{ tenantId: 1, status: 1 }`.

### 9. `orders`
- `id` (String, unique)
- `orderCode` (String, unique, e.g. `#RIT-1046`)
- `tenantId` (String, required)
- `type` (`'group' | 'individual'`, required)
- `groupId` (String, optional, sparse unique when present)
- `hostUserId` (String, required)
- `restaurantId` (String, required)
- `meetingPoint` (String, required)
- `deliveryFeePaise` (Number, integer >= 0)
- `extraChargePaise` (Number, integer >= 0)
- `totalOrderPaise` (Number, integer >= 0)
- `fulfillmentStatus` (`'confirmed' | 'packed' | 'assigned' | 'coming' | 'delivered'`)
- `assignedWorkerId` (String, optional)
- `pendingAssignmentReason` (String, optional)
- `deliveryOtpHash` (String, required, `select: false`) & `deliveryOtpEncrypted` or host-only `deliveryOtp` (see `DEC-004` in `DECISIONS.md`)
- `otpAttempts` (Number, default `0`)
- `otpLocked` (Boolean, default `false`)
- `cashStatus` (`'due' | 'recorded' | 'disputed'`, default `'due'`)
- `cashCollectedPaise` (Number, default `0`)
- `createdAtMs` (Number, required)
- `deliveredAtMs` (Number, optional)
- `participants` (Array of `OrderParticipantSnapshot`)
- **Indexes**: `{ tenantId: 1, createdAtMs: -1 }`; `{ tenantId: 1, restaurantId: 1, fulfillmentStatus: 1 }`; `{ tenantId: 1, assignedWorkerId: 1, fulfillmentStatus: 1 }`; `{ groupId: 1 }` unique sparse.

### 10. `idempotency_records`
- `key` (String, required)
- `tenantId` (String, required)
- `userId` (String, required)
- `orderId` (String, required)
- `createdAtMs` (Number, required)
- **Indexes**: `{ tenantId: 1, userId: 1, key: 1 }` unique.

### 11. `notifications`
- `id` (String, unique)
- `tenantId` (String, required)
- `recipientUserId` (String, required)
- `title` (String, required)
- `body` (String, required)
- `type` (`'group_invite' | 'order_status' | 'system'`)
- `groupId` (String, optional)
- `orderId` (String, optional)
- `read` (Boolean, default `false`)
- `createdAtMs` (Number, required)
- **Indexes**: `{ tenantId: 1, recipientUserId: 1, createdAtMs: -1 }`.

### 12. `outbox_events`
- `id` (String, unique)
- `tenantId` (String, required)
- `eventType` (`'SEND_EMAIL_OTP' | 'GROUP_CREATED' | 'GROUP_CLOSED' | 'ORDER_STATUS'`)
- `payload` (Mixed, sanitized — never stores plaintext secrets beyond bounded-TTL OTP relay if needed, or references challenge)
- `status` (`'pending' | 'processing' | 'sent' | 'failed'`)
- `attempts` (Number, default `0`)
- `nextAttemptAtMs` (Number, default `0`)
- `lastError` (String, optional)
- `createdAtMs` (Number, required)
- **Indexes**: `{ status: 1, nextAttemptAtMs: 1 }`.

### 13. `campus_configs`, `campus_ads`, `support_issues`, `audit_events`, `analytics_events`
- `campus_configs`: `{ tenantId (unique), extraChargePaise, orderSeq }`
- `campus_ads`: `{ id, tenantId, kicker, headline, body, ctaLabel, imageUrl?, active }`
- `support_issues`: `{ id, tenantId, orderCode, reporterUserId, description, status: 'open'|'resolved', createdAtMs }`
- `audit_events`: append-only `{ id, tenantId, actorId, actorPublicId, role, action, entityId, timestampMs, requestId, outcome, reason? }`
- `analytics_events`: `{ id, tenantId, event, userId?, groupId?, orderId?, metadata, createdAtMs }`
