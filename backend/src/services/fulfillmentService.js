import {
  CASH_STATUS,
  FULFILLMENT_STATUS,
  MAX_DELIVERY_OTP_ATTEMPTS,
  ROLES,
} from '../constants/index.js';
import { notificationRepository } from '../repositories/notificationRepository.js';
import { orderRepository } from '../repositories/orderRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { generateId, sha256 } from '../utils/crypto.js';
import { badRequest, conflict, forbidden, locked, notFound, unauthorized } from '../utils/errors.js';
import { recordAnalytics, recordAudit } from './auditService.js';
import { toOrderDtoForStaff } from './orderService.js';

async function emitOrderNotification(order, title, body) {
  const nowMs = Date.now();
  const recipientIds = [...new Set([order.hostUserId, ...order.participants.map((p) => p.userId)])];
  const notifs = recipientIds.map((uid) => ({
    id: generateId('notif'),
    tenantId: order.tenantId,
    recipientUserId: uid,
    title,
    body,
    type: 'order_status',
    orderId: order.id,
    read: false,
    createdAtMs: nowMs,
  }));
  await notificationRepository.createMany(notifs);
  await notificationRepository.enqueueOutbox({
    id: generateId('obx'),
    tenantId: order.tenantId,
    eventType: 'ORDER_STATUS',
    payload: { orderId: order.id, recipientUserIds: recipientIds, notifications: notifs },
    status: 'pending',
    attempts: 0,
    nextAttemptAtMs: 0,
    createdAtMs: nowMs,
  });
}

export const fulfillmentService = {
  async listManagerOrders(user) {
    if (!user.restaurantId) {
      throw forbidden('No restaurant assigned to manager.');
    }
    const orders = await orderRepository.listRestaurantOrdersInTenant(
      user.tenantId,
      user.restaurantId
    );
    return orders.map((o) => toOrderDtoForStaff(o, { includeConsolidated: true }));
  },

  async markOrderPacked(user, orderId, requestId) {
    const existing = await orderRepository.findByIdInTenant(user.tenantId, orderId);
    if (!existing) {
      throw notFound('Order not found.');
    }
    if (!user.restaurantId || existing.restaurantId !== user.restaurantId) {
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'ORDER_PACK_DENIED',
        entityId: existing.orderCode,
        outcome: 'denied',
        requestId,
      });
      throw forbidden('Only owning restaurant manager can pack this order.');
    }
    if (existing.fulfillmentStatus !== FULFILLMENT_STATUS.CONFIRMED) {
      throw conflict('Only confirmed orders can transition to packed.', 'INVALID_STATE_TRANSITION');
    }

    const availableWorker = await userRepository.findActiveWorkerInTenant(user.tenantId);
    const updated = await orderRepository.packOrderAtomically(
      user.tenantId,
      orderId,
      user.restaurantId,
      availableWorker?.id ?? null
    );
    if (!updated) {
      throw conflict('Order state changed concurrently.', 'INVALID_STATE_TRANSITION');
    }

    await recordAudit({
      tenantId: user.tenantId,
      actorId: user.id,
      actorPublicId: user.publicId,
      role: user.role,
      action: availableWorker ? 'ORDER_PACKED_AND_ASSIGNED' : 'ORDER_PACKED_PENDING_WORKER',
      entityId: updated.orderCode,
      outcome: 'success',
      requestId,
    });

    await emitOrderNotification(
      updated,
      `Order ${updated.orderCode} ${availableWorker ? 'packed & assigned' : 'packed'}`,
      availableWorker
        ? `Assigned to ${availableWorker.publicId} • Meet at ${updated.meetingPoint}`
        : `Packed at kitchen • Waiting for available delivery worker`
    );

    return toOrderDtoForStaff(updated, { includeConsolidated: true });
  },

  async listWorkerOrders(user) {
    const orders = await orderRepository.listWorkerOrdersInTenant(user.tenantId, user.id);
    return orders.map((o) => toOrderDtoForStaff(o));
  },

  async markOrderComing(user, orderId, requestId) {
    const existing = await orderRepository.findByIdInTenant(user.tenantId, orderId);
    if (!existing) {
      throw notFound('Order not found.');
    }
    if (existing.assignedWorkerId !== user.id) {
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'WORKER_COMING_DENIED',
        entityId: existing.orderCode,
        outcome: 'denied',
        requestId,
      });
      throw forbidden('Only the assigned delivery worker can start delivery.');
    }
    if (existing.fulfillmentStatus !== FULFILLMENT_STATUS.ASSIGNED) {
      throw conflict('Order must be in assigned state before coming.', 'INVALID_STATE_TRANSITION');
    }

    const updated = await orderRepository.markComingAtomically(user.tenantId, orderId, user.id);
    if (!updated) {
      throw conflict('Order state changed concurrently.', 'INVALID_STATE_TRANSITION');
    }

    await recordAudit({
      tenantId: user.tenantId,
      actorId: user.id,
      actorPublicId: user.publicId,
      role: user.role,
      action: 'WORKER_COMING',
      entityId: updated.orderCode,
      outcome: 'success',
      requestId,
    });

    await emitOrderNotification(
      updated,
      `Order ${updated.orderCode} coming`,
      `Assigned to ${user.publicId} • Share OTP only at handover`
    );

    return toOrderDtoForStaff(updated);
  },

  async verifyDeliveryOtp(user, orderId, enteredOtp, requestId) {
    const existing = await orderRepository.findByIdInTenant(user.tenantId, orderId);
    if (!existing) {
      throw notFound('Order not found.');
    }
    if (existing.assignedWorkerId !== user.id) {
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'OTP_VERIFY_DENIED',
        entityId: existing.orderCode,
        outcome: 'denied',
        requestId,
      });
      throw forbidden('Only assigned worker can verify handover OTP.');
    }
    if (existing.fulfillmentStatus === FULFILLMENT_STATUS.DELIVERED) {
      throw conflict('Order already delivered and OTP consumed.', 'ALREADY_DELIVERED');
    }
    if (existing.fulfillmentStatus !== FULFILLMENT_STATUS.COMING) {
      throw conflict('Order must be in coming state for handover verification.', 'INVALID_STATE_TRANSITION');
    }
    if (existing.otpLocked || existing.otpAttempts >= MAX_DELIVERY_OTP_ATTEMPTS) {
      throw locked('OTP verification locked after 3 invalid attempts. Escalate to admin.');
    }

    const nowMs = Date.now();
    const verified = await orderRepository.completeDeliveryWithOtpAtomically(
      user.tenantId,
      orderId,
      user.id,
      sha256(enteredOtp.trim()),
      nowMs
    );

    if (!verified) {
      const afterAttempt = await orderRepository.recordFailedOtpAttempt(
        user.tenantId,
        orderId,
        user.id
      );
      const attempts = afterAttempt?.otpAttempts ?? existing.otpAttempts + 1;
      const isLocked = Boolean(afterAttempt?.otpLocked || attempts >= MAX_DELIVERY_OTP_ATTEMPTS);

      // FR-AUD-01: Never log OTP values!
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'DELIVERY_OTP_REJECTED',
        entityId: existing.orderCode,
        outcome: 'failed',
        requestId,
        reason: `Attempt ${attempts}/${MAX_DELIVERY_OTP_ATTEMPTS}`,
      });

      if (isLocked) {
        throw locked('3 invalid OTP attempts. Handover locked; contact admin.');
      }
      throw unauthorized(
        `Incorrect OTP. ${MAX_DELIVERY_OTP_ATTEMPTS - attempts} attempt(s) remaining.`,
        'INVALID_DELIVERY_OTP'
      );
    }

    await recordAudit({
      tenantId: user.tenantId,
      actorId: user.id,
      actorPublicId: user.publicId,
      role: user.role,
      action: 'DELIVERY_OTP_VERIFIED',
      entityId: verified.orderCode,
      outcome: 'success',
      requestId,
    });

    await recordAnalytics({
      tenantId: verified.tenantId,
      event: 'delivery_completed',
      userId: user.id,
      orderId: verified.id,
      metadata: { elapsedMs: Math.max(0, nowMs - verified.createdAtMs) },
    });

    return toOrderDtoForStaff(verified);
  },

  async recordCashCollection(user, orderId, status, amountPaise, requestId) {
    const existing = await orderRepository.findByIdInTenant(user.tenantId, orderId);
    if (!existing) {
      throw notFound('Order not found.');
    }

    if (user.role === ROLES.WORKER && existing.assignedWorkerId !== user.id) {
      throw forbidden('Only the assigned worker or admin can record cash.');
    }

    if (!Number.isInteger(amountPaise) || amountPaise < 0) {
      throw badRequest('Cash amount must be a non-negative integer in paise.');
    }

    if (existing.cashStatus === CASH_STATUS.RECORDED && status === CASH_STATUS.RECORDED) {
      return toOrderDtoForStaff(existing);
    }

    const updated = await orderRepository.recordCashAtomically(
      user.tenantId,
      orderId,
      status,
      amountPaise
    );
    const finalOrder = updated || existing;

    await recordAudit({
      tenantId: user.tenantId,
      actorId: user.id,
      actorPublicId: user.publicId,
      role: user.role,
      action: `CASH_${status.toUpperCase()}`,
      entityId: finalOrder.orderCode,
      outcome: 'success',
      requestId,
    });

    await recordAnalytics({
      tenantId: finalOrder.tenantId,
      event: 'cash_recorded',
      userId: user.id,
      orderId: finalOrder.id,
      metadata: { amountPaise, state: status },
    });

    return toOrderDtoForStaff(finalOrder);
  },
};
