import mongoose from 'mongoose';
import { CASH_STATUS, FULFILLMENT_STATUS } from '../constants/index.js';

const frozenItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    name: { type: String, required: true },
    unitPricePaise: { type: Number, required: true, min: 1 },
    qty: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const participantSnapshotSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    publicId: { type: String, required: true },
    name: { type: String, required: true },
    items: { type: [frozenItemSchema], default: [] },
    itemsSubtotalPaise: { type: Number, required: true, min: 0 },
    deliverySharePaise: { type: Number, required: true, min: 0 },
    extraChargeSharePaise: { type: Number, required: true, min: 0 },
    totalDuePaise: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    orderCode: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true },
    type: { type: String, required: true, enum: ['group', 'individual'] },
    groupId: { type: String, required: false },
    hostUserId: { type: String, required: true },
    restaurantId: { type: String, required: true },
    meetingPoint: { type: String, required: true, trim: true },
    deliveryFeePaise: { type: Number, required: true, min: 0 },
    extraChargePaise: { type: Number, required: true, min: 0 },
    totalOrderPaise: { type: Number, required: true, min: 0 },
    fulfillmentStatus: {
      type: String,
      required: true,
      enum: Object.values(FULFILLMENT_STATUS),
      default: FULFILLMENT_STATUS.CONFIRMED,
    },
    assignedWorkerId: { type: String, required: false },
    pendingAssignmentReason: { type: String, required: false },
    deliveryOtpHash: { type: String, required: true, select: false },
    deliveryOtpEnc: { type: String, required: true, select: false },
    otpAttempts: { type: Number, default: 0 },
    otpLocked: { type: Boolean, default: false },
    cashStatus: {
      type: String,
      required: true,
      enum: Object.values(CASH_STATUS),
      default: CASH_STATUS.DUE,
    },
    cashCollectedPaise: { type: Number, default: 0, min: 0 },
    createdAtMs: { type: Number, required: true },
    deliveredAtMs: { type: Number, required: false },
    participants: { type: [participantSnapshotSchema], required: true },
  },
  { timestamps: true, versionKey: false }
);

orderSchema.index({ tenantId: 1, createdAtMs: -1 });
orderSchema.index({ tenantId: 1, restaurantId: 1, fulfillmentStatus: 1 });
orderSchema.index({ tenantId: 1, assignedWorkerId: 1, fulfillmentStatus: 1 });
orderSchema.index({ groupId: 1 }, { unique: true, sparse: true });

export const OrderModel = mongoose.model('Order', orderSchema);
