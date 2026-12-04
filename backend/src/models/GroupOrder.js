import mongoose from 'mongoose';
import { GROUP_STATUS } from '../constants/index.js';

const cartItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    name: { type: String, required: true },
    unitPricePaise: { type: Number, required: true, min: 1 },
    qty: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const groupParticipantSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true },
    joinedAtMs: { type: Number, required: true },
    items: { type: [cartItemSchema], default: [] },
  },
  { _id: false }
);

const groupOrderSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true },
    hostUserId: { type: String, required: true },
    restaurantId: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    meetingPoint: { type: String, required: true, trim: true },
    deadlineUtcMs: { type: Number, required: true },
    status: {
      type: String,
      required: true,
      enum: Object.values(GROUP_STATUS),
      default: GROUP_STATUS.OPEN,
    },
    participants: { type: [groupParticipantSchema], default: [] },
  },
  { timestamps: true, versionKey: false }
);

groupOrderSchema.index({ status: 1, deadlineUtcMs: 1 });
groupOrderSchema.index({ tenantId: 1, hostUserId: 1 });
groupOrderSchema.index({ tenantId: 1, status: 1 });

export const GroupOrderModel = mongoose.model('GroupOrder', groupOrderSchema);
