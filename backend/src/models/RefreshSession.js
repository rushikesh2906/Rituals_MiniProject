import mongoose from 'mongoose';

const refreshSessionSchema = new mongoose.Schema(
  {
    jti: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    tenantId: { type: String, required: true },
    tokenHash: { type: String, required: true },
    revoked: { type: Boolean, default: false },
    replacedByJti: { type: String, required: false },
    expiresAtMs: { type: Number, required: true },
    createdAtMs: { type: Number, required: true },
  },
  { versionKey: false }
);

refreshSessionSchema.index({ userId: 1, revoked: 1 });

export const RefreshSessionModel = mongoose.model('RefreshSession', refreshSessionSchema);
