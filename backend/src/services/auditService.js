import { adminRepository } from '../repositories/adminRepository.js';
import { generateId } from '../utils/crypto.js';

export async function recordAudit({
  tenantId,
  actorId,
  actorPublicId,
  role,
  action,
  entityId,
  outcome,
  requestId,
  reason,
}) {
  return adminRepository.appendAudit({
    id: generateId('aud'),
    tenantId,
    actorId,
    actorPublicId,
    role,
    action,
    entityId,
    timestampMs: Date.now(),
    requestId: requestId || 'req_system',
    outcome,
    reason,
  });
}

export async function recordAnalytics({
  tenantId,
  event,
  userId,
  groupId,
  orderId,
  metadata = {},
}) {
  return adminRepository.recordAnalytics({
    id: generateId('evt'),
    tenantId,
    event,
    userId,
    groupId,
    orderId,
    metadata,
    createdAtMs: Date.now(),
  });
}
