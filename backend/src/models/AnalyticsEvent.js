import mongoose from 'mongoose';

const analyticsEventSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true },
    event: {
      type: String,
      required: true,
      enum: [
        'signup_verified',
        'group_created',
        'invite_sent',
        'group_joined',
        'order_confirmed',
        'delivery_completed',
        'cash_recorded',
      ],
    },
    userId: { type: String, required: false },
    groupId: { type: String, required: false },
    orderId: { type: String, required: false },
    metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAtMs: { type: Number, required: true },
  },
  { versionKey: false }
);

analyticsEventSchema.index({ tenantId: 1, event: 1, createdAtMs: -1 });

export const AnalyticsEventModel = mongoose.model('AnalyticsEvent', analyticsEventSchema);
