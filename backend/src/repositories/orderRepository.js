import { CASH_STATUS, FULFILLMENT_STATUS, MAX_DELIVERY_OTP_ATTEMPTS } from '../constants/index.js';
import { CampusConfigModel } from '../models/CampusConfig.js';
import { IdempotencyRecordModel } from '../models/IdempotencyRecord.js';
import { OrderModel } from '../models/Order.js';

export const orderRepository = {
  async nextOrderNumber(tenantId) {
    const cfg = await CampusConfigModel.findOneAndUpdate(
      { tenantId },
      { $inc: { orderSeq: 1 }, $setOnInsert: { extraChargePaise: 0 } },
      { upsert: true, new: true }
    ).lean();
    return cfg.orderSeq;
  },

  findIdempotencyRecord(tenantId, userId, key) {
    return IdempotencyRecordModel.findOne({ tenantId, userId, key }).lean();
  },

  createIdempotencyRecord(doc) {
    return IdempotencyRecordModel.create(doc);
  },

  create(doc) {
    return OrderModel.create(doc);
  },

  findByIdInTenant(tenantId, orderId, { includeSecrets = false } = {}) {
    const q = OrderModel.findOne({ id: orderId, tenantId });
    if (includeSecrets) q.select('+deliveryOtpHash +deliveryOtpEnc');
    return q.lean();
  },

  findByGroupIdInTenant(tenantId, groupId, { includeSecrets = false } = {}) {
    const q = OrderModel.findOne({ groupId, tenantId });
    if (includeSecrets) q.select('+deliveryOtpHash +deliveryOtpEnc');
    return q.lean();
  },

  listCustomerOrdersInTenant(tenantId, userId) {
    return OrderModel.find({
      tenantId,
      $or: [{ hostUserId: userId }, { 'participants.userId': userId }],
    })
      .select('+deliveryOtpEnc')
      .sort({ createdAtMs: -1 })
      .lean();
  },

  listRestaurantOrdersInTenant(tenantId, restaurantId) {
    return OrderModel.find({ tenantId, restaurantId })
      .sort({ createdAtMs: -1 })
      .lean();
  },

  listWorkerOrdersInTenant(tenantId, workerId) {
    return OrderModel.find({ tenantId, assignedWorkerId: workerId })
      .sort({ createdAtMs: -1 })
      .lean();
  },

  listPendingAssignmentOrdersInTenant(tenantId) {
    return OrderModel.find({
      tenantId,
      fulfillmentStatus: FULFILLMENT_STATUS.PACKED,
      $or: [{ assignedWorkerId: null }, { assignedWorkerId: { $exists: false } }],
    })
      .sort({ createdAtMs: -1 })
      .lean();
  },

  packOrderAtomically(tenantId, orderId, restaurantId, workerId) {
    const update = workerId
      ? {
          $set: {
            fulfillmentStatus: FULFILLMENT_STATUS.ASSIGNED,
            assignedWorkerId: workerId,
          },
          $unset: { pendingAssignmentReason: '' },
        }
      : {
          $set: {
            fulfillmentStatus: FULFILLMENT_STATUS.PACKED,
            pendingAssignmentReason: 'No active delivery worker available',
          },
          $unset: { assignedWorkerId: '' },
        };

    return OrderModel.findOneAndUpdate(
      {
        id: orderId,
        tenantId,
        restaurantId,
        fulfillmentStatus: FULFILLMENT_STATUS.CONFIRMED,
      },
      update,
      { new: true }
    ).lean();
  },

  assignWorkerRetryAtomically(tenantId, orderId, workerId) {
    return OrderModel.findOneAndUpdate(
      {
        id: orderId,
        tenantId,
        fulfillmentStatus: FULFILLMENT_STATUS.PACKED,
        $or: [{ assignedWorkerId: null }, { assignedWorkerId: { $exists: false } }],
      },
      {
        $set: {
          fulfillmentStatus: FULFILLMENT_STATUS.ASSIGNED,
          assignedWorkerId: workerId,
        },
        $unset: { pendingAssignmentReason: '' },
      },
      { new: true }
    ).lean();
  },

  markComingAtomically(tenantId, orderId, workerId) {
    return OrderModel.findOneAndUpdate(
      {
        id: orderId,
        tenantId,
        assignedWorkerId: workerId,
        fulfillmentStatus: FULFILLMENT_STATUS.ASSIGNED,
      },
      { $set: { fulfillmentStatus: FULFILLMENT_STATUS.COMING } },
      { new: true }
    ).lean();
  },

  completeDeliveryWithOtpAtomically(tenantId, orderId, workerId, otpHash, nowMs) {
    return OrderModel.findOneAndUpdate(
      {
        id: orderId,
        tenantId,
        assignedWorkerId: workerId,
        fulfillmentStatus: FULFILLMENT_STATUS.COMING,
        otpLocked: false,
        deliveryOtpHash: otpHash,
      },
      {
        $set: {
          fulfillmentStatus: FULFILLMENT_STATUS.DELIVERED,
          deliveredAtMs: nowMs,
        },
        $inc: { otpAttempts: 1 },
      },
      { new: true }
    ).lean();
  },

  async recordFailedOtpAttempt(tenantId, orderId, workerId) {
    const updated = await OrderModel.findOneAndUpdate(
      {
        id: orderId,
        tenantId,
        assignedWorkerId: workerId,
        fulfillmentStatus: FULFILLMENT_STATUS.COMING,
        otpLocked: false,
      },
      { $inc: { otpAttempts: 1 } },
      { new: true }
    ).lean();

    if (updated && updated.otpAttempts >= MAX_DELIVERY_OTP_ATTEMPTS && !updated.otpLocked) {
      return OrderModel.findOneAndUpdate(
        { id: orderId, tenantId },
        { $set: { otpLocked: true } },
        { new: true }
      ).lean();
    }
    return updated;
  },

  recordCashAtomically(tenantId, orderId, status, amountPaise) {
    if (status === CASH_STATUS.RECORDED) {
      return OrderModel.collection.findOneAndUpdate(
        {
          id: orderId,
          tenantId,
          cashStatus: { $ne: CASH_STATUS.RECORDED },
        },
        { $set: { cashStatus: CASH_STATUS.RECORDED, cashCollectedPaise: amountPaise } },
        { returnDocument: 'after' }
      ).then((result) =>
        result?.value ??
        (result && !Object.prototype.hasOwnProperty.call(result, 'value') ? result : null)
      );
    }
    return OrderModel.findOneAndUpdate(
      { id: orderId, tenantId },
      { $set: { cashStatus: status, cashCollectedPaise: amountPaise } },
      { new: true }
    ).lean();
  },
};
