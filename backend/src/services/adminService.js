import { USER_STATUS } from '../constants/index.js';
import { adminRepository } from '../repositories/adminRepository.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { orderRepository } from '../repositories/orderRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { generateId } from '../utils/crypto.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { recordAudit } from './auditService.js';
import { toUserDto } from './authService.js';
import { toOrderDtoForStaff } from './orderService.js';

export const adminService = {
  async listUsers(tenantId) {
    const users = await userRepository.listByTenant(tenantId);
    return users.map(toUserDto);
  },

  async getOverview(tenantId) {
    const [users, restaurants, pendingOrders, config, ads, issues, auditEvents] = await Promise.all([
      userRepository.listByTenant(tenantId),
      catalogRepository.listRestaurantsInTenant(tenantId, { activeOnly: false }),
      orderRepository.listPendingAssignmentOrdersInTenant(tenantId),
      adminRepository.getCampusConfig(tenantId),
      adminRepository.listAdsInTenant(tenantId),
      adminRepository.listIssuesInTenant(tenantId),
      adminRepository.listAuditInTenant(tenantId, 100),
    ]);

    return {
      users: users.map(toUserDto),
      restaurants,
      pendingOrders: pendingOrders.map((o) => toOrderDtoForStaff(o)),
      extraChargePaise: config.extraChargePaise ?? 0,
      ads,
      issues,
      auditEvents,
    };
  },

  async setUserStatus(admin, targetUserId, status, requestId) {
    if (targetUserId === admin.id) {
      throw badRequest('Cannot suspend or modify own admin session.');
    }
    const target = await userRepository.findByIdInTenant(admin.tenantId, targetUserId);
    if (!target) {
      throw notFound('User not found in this campus tenant.');
    }
    const nextStatus =
      status ??
      (target.status === USER_STATUS.ACTIVE ? USER_STATUS.SUSPENDED : USER_STATUS.ACTIVE);

    if (target.role === 'worker' && nextStatus === USER_STATUS.ACTIVE && !target.emailVerified) {
      throw badRequest('Delivery worker must verify their email before approval.', 'WORKER_EMAIL_UNVERIFIED');
    }

    const updated = await userRepository.updateStatusInTenant(
      admin.tenantId,
      targetUserId,
      nextStatus
    );

    if (nextStatus === USER_STATUS.SUSPENDED) {
      await userRepository.revokeAllUserRefreshSessions(targetUserId);
    }

    await recordAudit({
      tenantId: admin.tenantId,
      actorId: admin.id,
      actorPublicId: admin.publicId,
      role: admin.role,
      action: `USER_${nextStatus.toUpperCase()}`,
      entityId: target.publicId,
      outcome: 'success',
      requestId,
    });

    return toUserDto(updated);
  },

  async setRestaurantActive(admin, restaurantId, active, requestId) {
    const target = await catalogRepository.findRestaurantInTenant(admin.tenantId, restaurantId);
    if (!target) {
      throw notFound('Restaurant not found in this campus tenant.');
    }
    const nextActive = typeof active === 'boolean' ? active : !target.active;
    const updated = await catalogRepository.toggleRestaurantActive(
      admin.tenantId,
      restaurantId,
      nextActive
    );

    await recordAudit({
      tenantId: admin.tenantId,
      actorId: admin.id,
      actorPublicId: admin.publicId,
      role: admin.role,
      action: nextActive ? 'RESTAURANT_ACTIVATED' : 'RESTAURANT_DEACTIVATED',
      entityId: target.name,
      outcome: 'success',
      requestId,
    });

    return updated;
  },

  async retryWorkerAssignment(admin, orderId, requestId) {
    const order = await orderRepository.findByIdInTenant(admin.tenantId, orderId);
    if (!order) {
      throw notFound('Order not found in this campus tenant.');
    }
    const availableWorker = await userRepository.findActiveWorkerInTenant(admin.tenantId);
    if (!availableWorker) {
      await recordAudit({
        tenantId: admin.tenantId,
        actorId: admin.id,
        actorPublicId: admin.publicId,
        role: admin.role,
        action: 'WORKER_RETRY_FAILED',
        entityId: order.orderCode,
        outcome: 'failed',
        requestId,
        reason: 'No active worker',
      });
      throw conflict('No active delivery worker available in this campus tenant.', 'NO_WORKER_AVAILABLE');
    }

    const updated = await orderRepository.assignWorkerRetryAtomically(
      admin.tenantId,
      orderId,
      availableWorker.id
    );
    if (!updated) {
      throw conflict('Order is already assigned or not in packed state.', 'INVALID_STATE_TRANSITION');
    }

    await recordAudit({
      tenantId: admin.tenantId,
      actorId: admin.id,
      actorPublicId: admin.publicId,
      role: admin.role,
      action: 'WORKER_ASSIGNED_RETRY',
      entityId: updated.orderCode,
      outcome: 'success',
      requestId,
    });

    return toOrderDtoForStaff(updated);
  },

  async setExtraChargePaise(admin, extraChargePaise, requestId) {
    if (!Number.isInteger(extraChargePaise) || extraChargePaise < 0) {
      throw badRequest('Extra charge must be a non-negative integer in paise.');
    }
    const updated = await adminRepository.setExtraChargePaise(admin.tenantId, extraChargePaise);
    await recordAudit({
      tenantId: admin.tenantId,
      actorId: admin.id,
      actorPublicId: admin.publicId,
      role: admin.role,
      action: 'EXTRA_CHARGE_UPDATED',
      entityId: `${extraChargePaise} paise`,
      outcome: 'success',
      requestId,
    });
    return { extraChargePaise: updated.extraChargePaise };
  },

  async updateAd(admin, adId, updates, requestId) {
    const updated = await adminRepository.updateAdInTenant(admin.tenantId, adId, updates);
    if (!updated) {
      throw notFound('Ad banner not found in this campus tenant.');
    }
    await recordAudit({
      tenantId: admin.tenantId,
      actorId: admin.id,
      actorPublicId: admin.publicId,
      role: admin.role,
      action: 'AD_UPDATED',
      entityId: adId,
      outcome: 'success',
      requestId,
    });
    return updated;
  },

  async submitSupportIssue(user, orderCode, description, requestId) {
    if (!description.trim()) {
      throw badRequest('Describe the issue before submitting.');
    }
    const created = await adminRepository.createIssue({
      id: generateId('iss'),
      tenantId: user.tenantId,
      orderCode: orderCode.trim(),
      reporterUserId: user.id,
      description: description.trim(),
      status: 'open',
      createdAtMs: Date.now(),
    });
    await recordAudit({
      tenantId: user.tenantId,
      actorId: user.id,
      actorPublicId: user.publicId,
      role: user.role,
      action: 'ISSUE_REPORTED',
      entityId: orderCode.trim(),
      outcome: 'success',
      requestId,
    });
    return created.toObject();
  },

  async resolveSupportIssue(admin, issueId, requestId) {
    const resolved = await adminRepository.resolveIssueInTenant(admin.tenantId, issueId);
    if (!resolved) {
      throw notFound('Support issue not found in this campus tenant.');
    }
    await recordAudit({
      tenantId: admin.tenantId,
      actorId: admin.id,
      actorPublicId: admin.publicId,
      role: admin.role,
      action: 'ISSUE_RESOLVED',
      entityId: issueId,
      outcome: 'success',
      requestId,
    });
    return resolved;
  },

  async listAuditEvents(tenantId, limit = 100) {
    return adminRepository.listAuditInTenant(tenantId, limit);
  },
};
