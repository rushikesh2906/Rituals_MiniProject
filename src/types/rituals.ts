export type UserRole = 'customer' | 'manager' | 'worker' | 'admin';

export type CustomerTab = 'home' | 'restaurants' | 'groups' | 'orders' | 'profile';
export type ManagerTab = 'products' | 'orders';
export type WorkerTab = 'assigned' | 'history';
export type AdminTab = 'users' | 'restaurants' | 'workers' | 'ads' | 'charges' | 'audit';

export type FulfillmentStatus = 'confirmed' | 'packed' | 'assigned' | 'coming' | 'delivered';
export type CashStatus = 'due' | 'recorded' | 'disputed';
export type GroupStatus = 'open' | 'closed_awaiting_host' | 'confirmed' | 'cancelled';

export interface Tenant {
  id: string;
  name: string;
  shortName: string;
}

export interface User {
  id: string;
  publicId: string;
  name: string;
  initials: string;
  email: string;
  role: UserRole;
  tenantId: string;
  status: 'active' | 'suspended' | 'pending';
  emailVerified: boolean;
  restaurantId?: string;
}

export interface FollowEdge {
  id: string;
  tenantId: string;
  followerId: string;
  followingId: string;
}

export interface Restaurant {
  id: string;
  tenantId: string;
  name: string;
  cuisineSummary: string;
  etaLabel: string;
  deliveryFeePaise: number;
  imageUrl: string;
  categories: Array<'snacks' | 'meals'>;
  active: boolean;
}

export interface Product {
  id: string;
  restaurantId: string;
  tenantId: string;
  name: string;
  description: string;
  pricePaise: number;
  active: boolean;
}

export interface CartItem {
  productId: string;
  name: string;
  unitPricePaise: number;
  qty: number;
}

export interface GroupParticipant {
  userId: string;
  joinedAtMs: number;
  items: CartItem[];
}

export interface GroupOrder {
  id: string;
  tenantId: string;
  hostUserId: string;
  restaurantId: string;
  title: string;
  meetingPoint: string;
  deadlineUtcMs: number;
  status: GroupStatus;
  participants: GroupParticipant[];
}

export interface OrderParticipantSnapshot {
  userId: string;
  publicId: string;
  name: string;
  items: CartItem[];
  itemsSubtotalPaise: number;
  deliverySharePaise: number;
  extraChargeSharePaise: number;
  totalDuePaise: number;
}

export interface Order {
  id: string;
  orderCode: string;
  tenantId: string;
  type: 'group' | 'individual';
  groupId?: string;
  hostUserId: string;
  restaurantId: string;
  meetingPoint: string;
  deliveryFeePaise: number;
  extraChargePaise: number;
  totalOrderPaise: number;
  fulfillmentStatus: FulfillmentStatus;
  assignedWorkerId?: string;
  pendingAssignmentReason?: string;
  deliveryOtp?: string;
  otpAttempts: number;
  otpLocked: boolean;
  cashStatus: CashStatus;
  cashCollectedPaise: number;
  createdAtMs: number;
  deliveredAtMs?: number;
  participants: OrderParticipantSnapshot[];
}

export interface AppNotification {
  id: string;
  tenantId: string;
  recipientUserId: string;
  title: string;
  body: string;
  type: 'group_invite' | 'order_status' | 'system';
  groupId?: string;
  orderId?: string;
  read: boolean;
  createdAtMs: number;
}

export interface CampusAd {
  id: string;
  tenantId: string;
  kicker: string;
  headline: string;
  body: string;
  ctaLabel: string;
  active: boolean;
}

export interface SupportIssue {
  id: string;
  tenantId: string;
  orderCode: string;
  reporterUserId: string;
  description: string;
  status: 'open' | 'resolved';
  createdAtMs: number;
}

export interface AuditEvent {
  id: string;
  tenantId: string;
  actorId: string;
  actorPublicId: string;
  role: UserRole;
  action: string;
  entityId: string;
  timestampMs: number;
  requestId: string;
  outcome: 'success' | 'denied' | 'failed';
  reason?: string;
}

export interface AuthSession {
  authenticated: boolean;
  userId: string;
  tenantId: string;
  jwtExpiresAtMs: number;
}
