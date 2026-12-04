import mongoose from 'mongoose';

const outboxEventSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true },
    eventType: {
      type: String,
      required: true,
      enum: ['SEND_EMAIL_OTP', 'GROUP_CREATED', 'GROUP_CLOSED', 'ORDER_STATUS'],
    },
    payload: { type: mongoose.Schema.Types.Mixed, required: true },
    status: {
      type: String,
      required: true,
      enum: ['pending', 'processing', 'sent', 'failed'],
      default: 'pending',
    },
    attempts: { type: Number, default: 0 },
    nextAttemptAtMs: { type: Number, default: 0 },
    lastError: { type: String, required: false },
    createdAtMs: { type: Number, required: true },
  },
  { versionKey: false }
);

outboxEventSchema.index({ status: 1, nextAttemptAtMs: 1 });

export const OutboxEventModel = mongoose.model('OutboxEvent', outboxEventSchema);
