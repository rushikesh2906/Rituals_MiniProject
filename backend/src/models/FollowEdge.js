import mongoose from 'mongoose';

const followEdgeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true },
    followerId: { type: String, required: true },
    followingId: { type: String, required: true },
    createdAtMs: { type: Number, required: true },
  },
  { versionKey: false }
);

followEdgeSchema.index({ tenantId: 1, followerId: 1, followingId: 1 }, { unique: true });
followEdgeSchema.index({ tenantId: 1, followingId: 1 });

export const FollowEdgeModel = mongoose.model('FollowEdge', followEdgeSchema);
