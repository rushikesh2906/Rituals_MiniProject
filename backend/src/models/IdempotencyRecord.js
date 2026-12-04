import mongoose from 'mongoose';

const idempotencyRecordSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    tenantId: { type: String, required: true },
    userId: { type: String, required: true },
    orderId: { type: String, required: true },
    createdAtMs: { type: Number, required: true },
  },
  { versionKey: false }
);

idempotencyRecordSchema.index({ tenantId: 1, userId: 1, key: 1 }, { unique: true });

export const IdempotencyRecordModel = mongoose.model('IdempotencyRecord', idempotencyRecordSchema);
