import { followRepository } from '../repositories/followRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { badRequest, notFound } from '../utils/errors.js';

export function toPublicProfileDto(user) {
  return {
    id: user.id,
    publicId: user.publicId,
    name: user.name,
    initials: user.initials,
    tenantId: user.tenantId,
  };
}

export const socialService = {
  async lookupPublicProfile(tenantId, exactPublicId) {
    const q = exactPublicId.trim().toLowerCase();
    if (!q) return null;
    const normalized = q.startsWith('@') ? q : `@${q}`;
    const found = await userRepository.findActiveCustomerByPublicIdInTenant(tenantId, normalized);
    return found ? toPublicProfileDto(found) : null;
  },

  async listFollowing(tenantId, userId) {
    const edges = await followRepository.listFollowingEdges(tenantId, userId);
    const followingIds = edges.map((e) => e.followingId);
    if (followingIds.length === 0) {
      return { following: [], edges: [] };
    }
    const tenantUsers = await userRepository.listByTenant(tenantId);
    const followingSet = new Set(followingIds);
    const following = tenantUsers
      .filter((u) => followingSet.has(u.id) && u.status === 'active')
      .map(toPublicProfileDto);
    return { following, edges };
  },

  async followUser(tenantId, followerId, targetUserId) {
    if (followerId === targetUserId) {
      throw badRequest('Self-follow is not allowed.', 'SELF_FOLLOW_REJECTED');
    }
    const target = await userRepository.findByIdInTenant(tenantId, targetUserId);
    if (!target || target.role !== 'customer' || target.status !== 'active') {
      throw notFound('User not found in your campus tenant.', 'USER_NOT_FOUND');
    }
    return followRepository.upsertFollow(tenantId, followerId, targetUserId);
  },

  async unfollowUser(tenantId, followerId, targetUserId) {
    await followRepository.deleteFollow(tenantId, followerId, targetUserId);
  },
};
