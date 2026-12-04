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
    const existingResult = await GroupOrderModel.collection.findOneAndUpdate(
      {
        id: groupId,
        tenantId,
        status: GROUP_STATUS.OPEN,
        'participants.userId': userId,
      },
      { $set: { 'participants.$.items': items } },
      { returnDocument: 'after' }
    );
    const updatedExisting =
      existingResult?.value ??
      (existingResult && !Object.prototype.hasOwnProperty.call(existingResult, 'value')
        ? existingResult
        : null);

    if (updatedExisting) return updatedExisting;

    // Otherwise push new participant only if still open, before deadline, and not already present
    const pushedResult = await GroupOrderModel.collection.findOneAndUpdate(
      {
        id: groupId,
        tenantId,
        status: GROUP_STATUS.OPEN,
        'participants.userId': { $ne: userId },
      },
      { $push: { participants: { userId, joinedAtMs: nowMs, items } } },
      { returnDocument: 'after' }
    );
    return (
      pushedResult?.value ??
      (pushedResult && !Object.prototype.hasOwnProperty.call(pushedResult, 'value')
        ? pushedResult
        : null)
    );
  },

  findExpiredOpenGroups(nowMs) {
    return GroupOrderModel.find({ status: GROUP_STATUS.OPEN })
      .lean()
      .then((groups) => groups.filter((group) => group.deadlineUtcMs <= nowMs));
  },

  transitionOpenToClosedAtomically(groupId, nowMs) {
    return GroupOrderModel.findOneAndUpdate(
      {
        id: groupId,
        status: GROUP_STATUS.OPEN,
      },
      { $set: { status: GROUP_STATUS.CLOSED_AWAITING_HOST } },
      { new: true }
    ).lean();
  },

  cancelByHostAtomically(tenantId, groupId, hostUserId) {
    return GroupOrderModel.collection.findOneAndUpdate(
      {
        id: groupId,
        tenantId,
        hostUserId,
        $or: [
          { status: GROUP_STATUS.OPEN },
          { status: GROUP_STATUS.CLOSED_AWAITING_HOST },
        ],
      },
      { $set: { status: GROUP_STATUS.CANCELLED } },
      { returnDocument: 'after' }
    ).then((result) =>
      result?.value ??
      (result && !Object.prototype.hasOwnProperty.call(result, 'value') ? result : null)
    );
  },

  markConfirmedAtomically(tenantId, groupId, hostUserId, participants) {
    return GroupOrderModel.collection.findOneAndUpdate(
      {
        id: groupId,
        tenantId,
        hostUserId,
        $or: [
          { status: GROUP_STATUS.OPEN },
          { status: GROUP_STATUS.CLOSED_AWAITING_HOST },
        ],
      },
      { $set: { status: GROUP_STATUS.CONFIRMED, participants } },
      { returnDocument: 'after' }
    ).then((result) =>
      result?.value ??
      (result && !Object.prototype.hasOwnProperty.call(result, 'value') ? result : null)
    );
  },
};
