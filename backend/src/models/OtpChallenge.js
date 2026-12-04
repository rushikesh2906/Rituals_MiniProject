import mongoose from 'mongoose';

const otpChallengeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    tenantId: { type: String, required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    purpose: { type: String, required: true, enum: ['register', 'login'] },
    codeHash: { type: String, required: true },
    expiresAtMs: { type: Number, required: true },
    used: { type: Boolean, default: false },
    attempts: { type: Number, default: 0 },
    createdAtMs: { type: Number, required: true },
  },
  { versionKey: false }
);

otpChallengeSchema.index({ userId: 1, used: 1, createdAtMs: -1 });

export const OtpChallengeModel = mongoose.model('OtpChallenge', otpChallengeSchema);
