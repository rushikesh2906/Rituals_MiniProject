import mongoose from 'mongoose';

const supportIssueSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true },
    orderCode: { type: String, required: true, trim: true },
    reporterUserId: { type: String, required: true },
    description: { type: String, required: true, trim: true },
    status: { type: String, required: true, enum: ['open', 'resolved'], default: 'open' },
    createdAtMs: { type: Number, required: true },
  },
  { versionKey: false }
);

supportIssueSchema.index({ tenantId: 1, createdAtMs: -1 });

export const SupportIssueModel = mongoose.model('SupportIssue', supportIssueSchema);
