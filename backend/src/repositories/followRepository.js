import { FollowEdgeModel } from '../models/FollowEdge.js';
import { generateId } from '../utils/crypto.js';

export const followRepository = {
  listFollowingEdges(tenantId, followerId) {
    return FollowEdgeModel.find({ tenantId, followerId }).lean();
  },

  listFollowerIds(tenantId, followingId) {
    return FollowEdgeModel.find({ tenantId, followingId }).distinct('followerId');
  },

  isFollowing(tenantId, followerId, followingId) {
    return FollowEdgeModel.exists({ tenantId, followerId, followingId });
  },

  async upsertFollow(tenantId, followerId, followingId) {
    return FollowEdgeModel.findOneAndUpdate(
      { tenantId, followerId, followingId },
      {
        $setOnInsert: {
          id: generateId('f'),
          tenantId,
          followerId,
          followingId,
          createdAtMs: Date.now(),
        },
      },
      { upsert: true, new: true }
    ).lean();
  },

  deleteFollow(tenantId, followerId, followingId) {
    return FollowEdgeModel.deleteOne({ tenantId, followerId, followingId });
  },
};
