# Rituals — Business Rules

All rules below are **enforced on the backend** regardless of frontend UI state.

- **BR-001 (Verified Active Access)**: Only `active` + `emailVerified` users may access protected endpoints; `suspended` or `pending` accounts are denied (`403`).
- **BR-002 (Single-Use Expiring OTP)**: Email OTPs expire after 5 minutes, are single-use, hashed at rest, and rate-limited. Replayed, expired, or wrong OTPs fail and are audited.
- **BR-003 (Tenant Isolation)**: Users can only query, follow, order, join groups, or manage resources inside their authenticated `tenantId`. Cross-tenant access returns `404` or `403`.
- **BR-004 (Social Graph Integrity)**: Self-follow (`followerId === followingId`) is rejected (`400`). Follow creation is idempotent (no duplicate edges). Only `active` `customer` accounts in the same tenant are discoverable by exact `@publicId`.
- **BR-005 (Follower-Only Group Invitations & Joins)**: Creating a group notifies ONLY current followers of the host within the same tenant. Joining a group is allowed ONLY if the user is the host or currently follows the host, `group.status === 'open'`, and `serverNowMs < group.deadlineUtcMs`.
- **BR-006 (Atomic Deadline Closure & Host-Alone Policy)**: Groups automatically transition to `closed_awaiting_host` once `deadlineUtcMs` passes. A group with 1 participant (host alone) is NEVER silently converted into an individual order; the host must explicitly confirm `convert_solo` or `cancel`.
- **BR-007 (One Restaurant Per Order/Group)**: All items in a cart, individual order, or group order must belong to one active restaurant in the active tenant.
- **BR-008 (Integer-Paise Fee Splitting)**: Delivery fees and platform extra charges are split across participants using `base = Math.floor(total / count)` and `remainder = total % count`, adding `+1` paise to the first `remainder` participants so the sum strictly equals the original fee.
- **BR-009 (Checkout Price & Availability Lock)**: Checkout validates live product prices and `active` status on the server. If prices changed or items became inactive compared to the client's snapshot, checkout is rejected (`409 Conflict`) with discrepancy details. Confirmed orders freeze line items and charges permanently.
- **BR-010 (Idempotent Order Confirmation)**: Submitting individual checkout with the same `idempotencyKey` returns the original order without creating duplicates. Confirming a group produces at most one `Order` (`unique` sparse index on `groupId`).
- **BR-011 (Fulfillment State Machine)**:
  - `confirmed -> packed` (owning restaurant `manager` only; auto-assigns an active tenant `worker` transitioning immediately to `assigned`, or stays `packed` with `pendingAssignmentReason` if none available).
  - `packed -> assigned` (`admin` retry assignment when an active tenant `worker` exists).
  - `assigned -> coming` (`assignedWorkerId` only).
  - `coming -> delivered` (`assignedWorkerId` only, via valid 4-digit host delivery OTP).
- **BR-012 (Host-Only Delivery OTP & Attempt Limit)**: Only `order.hostUserId` may retrieve the 4-digit delivery OTP while undelivered. Workers, other participants, managers, and admins cannot read it. After 3 invalid verification attempts, `otpLocked` becomes `true` and verification is blocked pending admin escalation.
- **BR-013 (Separate Cash Ledger)**: `cashStatus` (`due`, `recorded`, `disputed`) is independent of `fulfillmentStatus`. Delivering an order does not mark cash as paid; recording cash does not mark an order delivered. Repeated `recorded` calls are idempotent.
- **BR-014 (Future-Only Extra Charges)**: Updating `extraChargePaise` by an admin affects only newly confirmed future orders; existing frozen orders remain immutable.
- **BR-015 (Manager Ownership)**: Managers can create/update products and pack orders ONLY for `currentUser.restaurantId`.
