import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true },
    recipientUserId: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    type: { type: String, required: true, enum: ['group_invite', 'order_status', 'system'] },
    groupId: { type: String, required: false },
    orderId: { type: String, required: false },
    read: { type: Boolean, default: false },
    createdAtMs: { type: Number, required: true },
  },
  { versionKey: false }
);

notificationSchema.index({ tenantId: 1, recipientUserId: 1, createdAtMs: -1 });

export const NotificationModel = mongoose.model('Notification', notificationSchema);
