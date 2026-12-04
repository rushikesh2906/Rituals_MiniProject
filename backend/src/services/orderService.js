import { CASH_STATUS, FULFILLMENT_STATUS } from '../constants/index.js';
import { adminRepository } from '../repositories/adminRepository.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { orderRepository } from '../repositories/orderRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import {
  decryptSecret,
  encryptSecret,
  generateId,
  generateNumericOtp,
  sha256,
} from '../utils/crypto.js';
import { badRequest, conflict, notFound } from '../utils/errors.js';
import { splitIntegerPaise } from '../utils/money.js';
import { recordAnalytics, recordAudit } from './auditService.js';

export function toOrderDtoForCustomer(order, requestingUserId) {
  const isHost = order.hostUserId === requestingUserId;
  let deliveryOtp;
  if (isHost && order.fulfillmentStatus !== FULFILLMENT_STATUS.DELIVERED && order.deliveryOtpEnc) {
    try {
      deliveryOtp = decryptSecret(order.deliveryOtpEnc);
    } catch {
      deliveryOtp = undefined;
    }
  }

  // FR-ORD-02: Non-host participants cannot access other customers' private totals/items
  const visibleParticipants = isHost
    ? order.participants
    : order.participants.filter((p) => p.userId === requestingUserId);

  return {
    id: order.id,
    orderCode: order.orderCode,
    tenantId: order.tenantId,
    type: order.type,
    ...(order.groupId ? { groupId: order.groupId } : {}),
    hostUserId: order.hostUserId,
    restaurantId: order.restaurantId,
    meetingPoint: order.meetingPoint,
    deliveryFeePaise: order.deliveryFeePaise,
    extraChargePaise: order.extraChargePaise,
    totalOrderPaise: isHost
      ? order.totalOrderPaise
      : visibleParticipants[0]?.totalDuePaise ?? 0,
    participantCount: order.participants.length,
    fulfillmentStatus: order.fulfillmentStatus,
    ...(order.assignedWorkerId ? { assignedWorkerId: order.assignedWorkerId } : {}),
    ...(order.pendingAssignmentReason
      ? { pendingAssignmentReason: order.pendingAssignmentReason }
      : {}),
    ...(deliveryOtp ? { deliveryOtp } : {}),
    otpAttempts: order.otpAttempts,
    otpLocked: order.otpLocked,
    cashStatus: order.cashStatus,
    cashCollectedPaise: order.cashCollectedPaise,
    createdAtMs: order.createdAtMs,
    ...(order.deliveredAtMs ? { deliveredAtMs: order.deliveredAtMs } : {}),
    participants: visibleParticipants,
  };
}

export function toOrderDtoForStaff(order, { includeConsolidated = false } = {}) {
  const dto = {
    id: order.id,
    orderCode: order.orderCode,
    tenantId: order.tenantId,
    type: order.type,
    ...(order.groupId ? { groupId: order.groupId } : {}),
    hostUserId: order.hostUserId,
    restaurantId: order.restaurantId,
    meetingPoint: order.meetingPoint,
    deliveryFeePaise: order.deliveryFeePaise,
    extraChargePaise: order.extraChargePaise,
    totalOrderPaise: order.totalOrderPaise,
    fulfillmentStatus: order.fulfillmentStatus,
    ...(order.assignedWorkerId ? { assignedWorkerId: order.assignedWorkerId } : {}),
    ...(order.pendingAssignmentReason
      ? { pendingAssignmentReason: order.pendingAssignmentReason }
      : {}),
    otpAttempts: order.otpAttempts,
    otpLocked: order.otpLocked,
    cashStatus: order.cashStatus,
    cashCollectedPaise: order.cashCollectedPaise,
    createdAtMs: order.createdAtMs,
    ...(order.deliveredAtMs ? { deliveredAtMs: order.deliveredAtMs } : {}),
    participants: order.participants,
  };

  if (includeConsolidated) {
    const summed = new Map();
    for (const p of order.participants || []) {
      for (const item of p.items || []) {
        const prev = summed.get(item.productId);
        if (prev) {
          prev.qty += item.qty;
        } else {
          summed.set(item.productId, {
            productId: item.productId,
            name: item.name,
            qty: item.qty,
          });
        }
      }
    }
    dto.consolidatedItems = Array.from(summed.values());
  }

  return dto;
}

export const orderService = {
  async validateCart({ tenantId, restaurantId, items }) {
    const restaurant = await catalogRepository.findRestaurantInTenant(tenantId, restaurantId, {
      activeOnly: true,
    });
    if (!restaurant) {
      throw notFound('Selected restaurant is inactive or not found.');
    }

    const productIds = items.map((i) => i.productId);
    const liveProducts = await catalogRepository.findProductsByIdsInTenant(
      tenantId,
      restaurantId,
      productIds
    );
    const liveMap = new Map(liveProducts.map((p) => [p.id, p]));

    const priceChanges = [];
    const unavailableItems = [];
    const resolvedItems = [];

    for (const item of items) {
      const live = liveMap.get(item.productId);
      if (!live || !live.active) {
        unavailableItems.push(item.name || item.productId);
        continue;
      }
      if (
        item.unitPricePaise !== undefined &&
        live.pricePaise !== item.unitPricePaise
      ) {
        priceChanges.push({
          productId: live.id,
          name: live.name,
          oldPricePaise: item.unitPricePaise,
          newPricePaise: live.pricePaise,
        });
      }
      resolvedItems.push({
        productId: live.id,
        name: live.name,
        unitPricePaise: live.pricePaise,
        qty: item.qty,
      });
    }

    return {
      valid: priceChanges.length === 0 && unavailableItems.length === 0,
      priceChanges,
      unavailableItems,
      resolvedItems,
    };
  },

  async createIndividualOrder({
    user,
    restaurantId,
    meetingPoint,
    items,
    idempotencyKey,
    requestId,
  }) {
    const existingIdemp = await orderRepository.findIdempotencyRecord(
      user.tenantId,
      user.id,
      idempotencyKey
    );
    if (existingIdemp) {
      const existingOrder = await orderRepository.findByIdInTenant(
        user.tenantId,
        existingIdemp.orderId,
        { includeSecrets: true }
      );
      if (existingOrder) {
        return {
          replayed: true,
          order: toOrderDtoForCustomer(existingOrder, user.id),
        };
      }
    }

    const restaurant = await catalogRepository.findRestaurantInTenant(
      user.tenantId,
      restaurantId,
      { activeOnly: true }
    );
    if (!restaurant) {
      throw notFound('Selected restaurant is currently inactive.');
    }

    const validation = await this.validateCart({
      tenantId: user.tenantId,
      restaurantId,
      items: items.map((i) => ({
        productId: i.productId,
        unitPricePaise: i.expectedPricePaise,
        qty: i.qty,
        name: i.name,
      })),
    });

    if (validation.unavailableItems.length > 0) {
      throw conflict(
        `Unavailable item(s): ${validation.unavailableItems.join(', ')}.`,
        'ITEM_UNAVAILABLE',
        validation.unavailableItems
      );
    }
    if (validation.priceChanges.length > 0) {
      throw conflict(
        'Menu prices updated by restaurant. Confirm updated prices before placing order.',
        'PRICE_CHANGED',
        validation.priceChanges
      );
    }

    const config = await adminRepository.getCampusConfig(user.tenantId);
    const extraChargePaise = config.extraChargePaise ?? 0;
    const orderNumber = await orderRepository.nextOrderNumber(user.tenantId);
    const orderCode = `#RIT-${orderNumber}`;

    const itemsSubtotalPaise = validation.resolvedItems.reduce(
      (sum, it) => sum + it.unitPricePaise * it.qty,
      0
    );
    const totalDuePaise = itemsSubtotalPaise + restaurant.deliveryFeePaise + extraChargePaise;
    const deliveryOtp = generateNumericOtp(4);
    const nowMs = Date.now();

    const orderDoc = {
      id: generateId('ord'),
      orderCode,
      tenantId: user.tenantId,
      type: 'individual',
      hostUserId: user.id,
      restaurantId: restaurant.id,
      meetingPoint: meetingPoint.trim(),
      deliveryFeePaise: restaurant.deliveryFeePaise,
      extraChargePaise,
      totalOrderPaise: totalDuePaise,
      fulfillmentStatus: FULFILLMENT_STATUS.CONFIRMED,
      deliveryOtpHash: sha256(deliveryOtp),
      deliveryOtpEnc: encryptSecret(deliveryOtp),
      otpAttempts: 0,
      otpLocked: false,
      cashStatus: CASH_STATUS.DUE,
      cashCollectedPaise: 0,
      createdAtMs: nowMs,
      participants: [
        {
          userId: user.id,
          publicId: user.publicId,
          name: user.name,
          items: validation.resolvedItems,
          itemsSubtotalPaise,
          deliverySharePaise: restaurant.deliveryFeePaise,
          extraChargeSharePaise: extraChargePaise,
          totalDuePaise,
        },
      ],
    };

    try {
      await orderRepository.createIdempotencyRecord({
        key: idempotencyKey,
        tenantId: user.tenantId,
        userId: user.id,
        orderId: orderDoc.id,
        createdAtMs: nowMs,
      });
    } catch (err) {
      if (err?.code === 11000) {
        const dup = await orderRepository.findIdempotencyRecord(
          user.tenantId,
          user.id,
          idempotencyKey
        );
        if (dup) {
          const existingOrder = await orderRepository.findByIdInTenant(
            user.tenantId,
            dup.orderId,
            { includeSecrets: true }
          );
          if (existingOrder) {
            return {
              replayed: true,
              order: toOrderDtoForCustomer(existingOrder, user.id),
            };
          }
        }
      }
      throw err;
    }

    const created = await orderRepository.create(orderDoc);

    await recordAudit({
      tenantId: user.tenantId,
      actorId: user.id,
      actorPublicId: user.publicId,
      role: user.role,
      action: 'INDIVIDUAL_ORDER_CONFIRMED',
      entityId: orderCode,
      outcome: 'success',
      requestId,
    });

    await recordAnalytics({
      tenantId: user.tenantId,
      event: 'order_confirmed',
      userId: user.id,
      orderId: created.id,
      metadata: { type: 'individual', participantCount: 1, deliveryFeePaise: restaurant.deliveryFeePaise },
    });

    const plain = created.toObject();
    plain.deliveryOtpEnc = orderDoc.deliveryOtpEnc;
    return {
      replayed: false,
      order: toOrderDtoForCustomer(plain, user.id),
    };
  },

  async createOrderFromGroup({ group, hostUser, requestId }) {
    const restaurant = await catalogRepository.findRestaurantInTenant(
      group.tenantId,
      group.restaurantId,
      { activeOnly: true }
    );
    if (!restaurant) {
      throw conflict('Selected restaurant is inactive.', 'RESTAURANT_INACTIVE');
    }

    const participantsWithItems = group.participants.filter((p) => p.items && p.items.length > 0);
    if (participantsWithItems.length === 0) {
      throw badRequest('At least one participant must have items to confirm group order.');
    }

    // Re-validate all items against live catalog
    const allProductIds = [
      ...new Set(participantsWithItems.flatMap((p) => p.items.map((i) => i.productId))),
    ];
    const liveProducts = await catalogRepository.findProductsByIdsInTenant(
      group.tenantId,
      group.restaurantId,
      allProductIds
    );
    const liveMap = new Map(liveProducts.map((p) => [p.id, p]));

    const priceChanges = [];
    const unavailableItems = [];

    for (const p of participantsWithItems) {
      for (const item of p.items) {
        const live = liveMap.get(item.productId);
        if (!live || !live.active) {
          unavailableItems.push(item.name);
        } else if (live.pricePaise !== item.unitPricePaise) {
          priceChanges.push({
            productId: live.id,
            name: live.name,
            oldPricePaise: item.unitPricePaise,
            newPricePaise: live.pricePaise,
          });
        }
      }
    }

    if (unavailableItems.length > 0) {
      throw conflict(
        `Unavailable item(s): ${unavailableItems.join(', ')}.`,
        'ITEM_UNAVAILABLE',
        unavailableItems
      );
    }
    if (priceChanges.length > 0) {
      throw conflict(
        'Catalog prices changed before confirmation.',
        'PRICE_CHANGED',
        priceChanges
      );
    }

    const config = await adminRepository.getCampusConfig(group.tenantId);
    const extraChargePaise = config.extraChargePaise ?? 0;
    const orderNumber = await orderRepository.nextOrderNumber(group.tenantId);
    const orderCode = `#RIT-${orderNumber}`;

    const count = participantsWithItems.length;
    const feeShares = splitIntegerPaise(restaurant.deliveryFeePaise, count);
    const extraShares = splitIntegerPaise(extraChargePaise, count);

    const tenantUsers = await userRepository.listByTenant(group.tenantId);
    const userMap = new Map(tenantUsers.map((u) => [u.id, u]));

    const participantSnapshots = participantsWithItems.map((p, idx) => {
      const u = userMap.get(p.userId);
      const itemsSubtotalPaise = p.items.reduce(
        (sum, item) => sum + item.unitPricePaise * item.qty,
        0
      );
      const deliverySharePaise = feeShares[idx] ?? 0;
      const extraChargeSharePaise = extraShares[idx] ?? 0;
      return {
        userId: p.userId,
        publicId: u?.publicId ?? '@student',
        name: u?.name ?? 'Student',
        items: p.items,
        itemsSubtotalPaise,
        deliverySharePaise,
        extraChargeSharePaise,
        totalDuePaise: itemsSubtotalPaise + deliverySharePaise + extraChargeSharePaise,
      };
    });

    const totalOrderPaise = participantSnapshots.reduce((s, p) => s + p.totalDuePaise, 0);
    const deliveryOtp = generateNumericOtp(4);
    const nowMs = Date.now();

    const orderDoc = {
      id: generateId('ord'),
      orderCode,
      tenantId: group.tenantId,
      type: count > 1 ? 'group' : 'individual',
      groupId: group.id,
      hostUserId: group.hostUserId,
      restaurantId: group.restaurantId,
      meetingPoint: group.meetingPoint,
      deliveryFeePaise: restaurant.deliveryFeePaise,
      extraChargePaise,
      totalOrderPaise,
      fulfillmentStatus: FULFILLMENT_STATUS.CONFIRMED,
      deliveryOtpHash: sha256(deliveryOtp),
      deliveryOtpEnc: encryptSecret(deliveryOtp),
      otpAttempts: 0,
      otpLocked: false,
      cashStatus: CASH_STATUS.DUE,
      cashCollectedPaise: 0,
      createdAtMs: nowMs,
      participants: participantSnapshots,
    };

    let created;
    try {
      created = await orderRepository.create(orderDoc);
    } catch (err) {
      if (err?.code === 11000) {
        const existing = await orderRepository.findByGroupIdInTenant(group.tenantId, group.id, {
          includeSecrets: true,
        });
        if (existing) {
          return toOrderDtoForCustomer(existing, hostUser.id);
        }
      }
      throw err;
    }

    await recordAudit({
      tenantId: group.tenantId,
      actorId: hostUser.id,
      actorPublicId: hostUser.publicId,
      role: hostUser.role,
      action: 'GROUP_ORDER_CONFIRMED',
      entityId: orderCode,
      outcome: 'success',
      requestId,
    });

    await recordAnalytics({
      tenantId: group.tenantId,
      event: 'order_confirmed',
      userId: hostUser.id,
      groupId: group.id,
      orderId: created.id,
      metadata: {
        type: orderDoc.type,
        participantCount: count,
        deliveryFeePaise: restaurant.deliveryFeePaise,
      },
    });

    const plain = created.toObject();
    plain.deliveryOtpEnc = orderDoc.deliveryOtpEnc;
    return toOrderDtoForCustomer(plain, hostUser.id);
  },

  async listCustomerOrders(user) {
    const orders = await orderRepository.listCustomerOrdersInTenant(user.tenantId, user.id);
    return orders.map((o) => toOrderDtoForCustomer(o, user.id));
  },

  async getCustomerOrderById(user, orderId) {
    const order = await orderRepository.findByIdInTenant(user.tenantId, orderId, {
      includeSecrets: true,
    });
    if (!order) {
      throw notFound('Order not found.');
    }
    const isParticipant =
      order.hostUserId === user.id || order.participants.some((p) => p.userId === user.id);
    if (!isParticipant) {
      throw notFound('Order not found.');
    }
    return toOrderDtoForCustomer(order, user.id);
  },
};
