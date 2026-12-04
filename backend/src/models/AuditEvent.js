import mongoose from 'mongoose';
import { ROLES } from '../constants/index.js';

const auditEventSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true },
    actorId: { type: String, required: true },
    actorPublicId: { type: String, required: true },
    role: { type: String, required: true, enum: Object.values(ROLES) },
    action: { type: String, required: true },
    entityId: { type: String, required: true },
    timestampMs: { type: Number, required: true },
    requestId: { type: String, required: true },
    outcome: { type: String, required: true, enum: ['success', 'denied', 'failed'] },
    reason: { type: String, required: false },
  },
  { versionKey: false }
);

auditEventSchema.index({ tenantId: 1, timestampMs: -1 });

export const AuditEventModel = mongoose.model('AuditEvent', auditEventSchema);
