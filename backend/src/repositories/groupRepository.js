import { GROUP_STATUS } from '../constants/index.js';
import { GroupOrderModel } from '../models/GroupOrder.js';

export const groupRepository = {
  create(doc) {
    return GroupOrderModel.create(doc);
  },

  findByIdInTenant(tenantId, groupId) {
    return GroupOrderModel.findOne({ id: groupId, tenantId }).lean();
  },

  listEligibleInTenant(tenantId, userId, followingIds) {
    return GroupOrderModel.find({
      tenantId,
      status: { $ne: GROUP_STATUS.CANCELLED },
      $or: [
        { hostUserId: userId },
        { hostUserId: { $in: followingIds } },
        { 'participants.userId': userId },
      ],
    })
      .sort({ createdAt: -1 })
      .lean();
  },

  /**
   * Atomic deadline-checked participant upsert (FR-GRP-03, FR-GRP-04).
   * Prevents late joins even if the background deadline worker has not run yet.
   */
  async upsertParticipantBeforeDeadline(tenantId, groupId, userId, items, nowMs) {
    // First try updating existing participant atomically
    const updatedExisting = await GroupOrderModel.findOneAndUpdate(
      {
        id: groupId,
        tenantId,
        status: GROUP_STATUS.OPEN,
        deadlineUtcMs: { $gt: nowMs },
        'participants.userId': userId,
      },
      {
        $set: { 'participants.$.items': items },
      },
      { new: true }
    ).lean();

    if (updatedExisting) return updatedExisting;

    // Otherwise push new participant only if still open, before deadline, and not already present
    return GroupOrderModel.findOneAndUpdate(
      {
        id: groupId,
        tenantId,
        status: GROUP_STATUS.OPEN,
        deadlineUtcMs: { $gt: nowMs },
        'participants.userId': { $ne: userId },
      },
      {
        $push: {
          participants: { userId, joinedAtMs: nowMs, items },
        },
      },
      { new: true }
    ).lean();
  },

  findExpiredOpenGroups(nowMs) {
    return GroupOrderModel.find({
      status: GROUP_STATUS.OPEN,
      deadlineUtcMs: { $lte: nowMs },
    }).lean();
  },

  transitionOpenToClosedAtomically(groupId, nowMs) {
    return GroupOrderModel.findOneAndUpdate(
      {
        id: groupId,
        status: GROUP_STATUS.OPEN,
        deadlineUtcMs: { $lte: nowMs },
      },
      { $set: { status: GROUP_STATUS.CLOSED_AWAITING_HOST } },
      { new: true }
    ).lean();
  },

  cancelByHostAtomically(tenantId, groupId, hostUserId) {
    return GroupOrderModel.findOneAndUpdate(
      {
        id: groupId,
        tenantId,
        hostUserId,
        status: { $in: [GROUP_STATUS.OPEN, GROUP_STATUS.CLOSED_AWAITING_HOST] },
      },
      { $set: { status: GROUP_STATUS.CANCELLED } },
      { new: true }
    ).lean();
  },

  markConfirmedAtomically(tenantId, groupId, hostUserId, participants) {
    return GroupOrderModel.findOneAndUpdate(
      {
        id: groupId,
        tenantId,
        hostUserId,
        status: { $in: [GROUP_STATUS.OPEN, GROUP_STATUS.CLOSED_AWAITING_HOST] },
      },
      { $set: { status: GROUP_STATUS.CONFIRMED, participants } },
      { new: true }
    ).lean();
  },
};
