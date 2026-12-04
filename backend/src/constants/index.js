export const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  MANAGER: 'manager',
  WORKER: 'worker',
  ADMIN: 'admin',
});

export const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  PENDING: 'pending',
});

export const GROUP_STATUS = Object.freeze({
  OPEN: 'open',
  CLOSED_AWAITING_HOST: 'closed_awaiting_host',
  CONFIRMED: 'confirmed',
  CANCELLED: 'cancelled',
});

export const FULFILLMENT_STATUS = Object.freeze({
  CONFIRMED: 'confirmed',
  PACKED: 'packed',
  ASSIGNED: 'assigned',
  COMING: 'coming',
  DELIVERED: 'delivered',
});

export const CASH_STATUS = Object.freeze({
  DUE: 'due',
  RECORDED: 'recorded',
  DISPUTED: 'disputed',
});

export const EMAIL_OTP_TTL_MS = 5 * 60 * 1000;
export const MAX_DELIVERY_OTP_ATTEMPTS = 3;
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
