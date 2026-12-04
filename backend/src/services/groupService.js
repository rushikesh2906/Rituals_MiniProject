import { GROUP_STATUS } from '../constants/index.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { followRepository } from '../repositories/followRepository.js';
import { groupRepository } from '../repositories/groupRepository.js';
import { notificationRepository } from '../repositories/notificationRepository.js';
import { orderRepository } from '../repositories/orderRepository.js';
import { generateId } from '../utils/crypto.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/errors.js';
import { recordAnalytics, recordAudit } from './auditService.js';
import { orderService, toOrderDtoForCustomer } from './orderService.js';

async function resolveItemsFromCatalog(tenantId, restaurantId, rawItems = []) {
  if (!rawItems || rawItems.length === 0) return [];
  const productIds = rawItems.map((i) => i.productId);
  const liveProducts = await catalogRepository.findProductsByIdsInTenant(
    tenantId,
    restaurantId,
    productIds
  );
  const liveMap = new Map(liveProducts.map((p) => [p.id, p]));

  return rawItems.map((item) => {
    const live = liveMap.get(item.productId);
    if (!live || !live.active) {
      throw conflict(`Product ${item.productId} is unavailable.`, 'ITEM_UNAVAILABLE');
    }
    return {
      productId: live.id,
      name: live.name,
      unitPricePaise: live.pricePaise,
      qty: item.qty,
    };
  });
}

export const groupService = {
  async listEligibleGroups(user) {
    const edges = await followRepository.listFollowingEdges(user.tenantId, user.id);
    const followingIds = edges.map((e) => e.followingId);
    return groupRepository.listEligibleInTenant(user.tenantId, user.id, followingIds);
  },

  async createGroup({ user, restaurantId, meetingPoint, deadlineMins, initialItems = [], requestId }) {
    const cleanPoint = meetingPoint.trim();
    if (!cleanPoint) {
      throw badRequest('Campus meeting point is required.');
    }
    if (!Number.isInteger(deadlineMins) || deadlineMins <= 0) {
      throw badRequest('Deadline must be in the future.');
    }

    const restaurant = await catalogRepository.findRestaurantInTenant(
      user.tenantId,
      restaurantId,
      { activeOnly: true }
    );
    if (!restaurant) {
      throw notFound('Restaurant not available in your campus tenant.');
    }

    const resolvedItems = await resolveItemsFromCatalog(user.tenantId, restaurant.id, initialItems);
    const nowMs = Date.now();
    const deadlineUtcMs = nowMs + deadlineMins * 60 * 1000;

    const groupDoc = {
      id: generateId('grp'),
      tenantId: user.tenantId,
      hostUserId: user.id,
      restaurantId: restaurant.id,
      title: `${restaurant.name.split(' ')[0]} Run — ${cleanPoint}`,
      meetingPoint: cleanPoint,
      deadlineUtcMs,
      status: GROUP_STATUS.OPEN,
      participants: [
        {
          userId: user.id,
          joinedAtMs: nowMs,
          items: resolvedItems,
        },
      ],
    };

    const createdGroup = await groupRepository.create(groupDoc);

    // FR-GRP-02 & FR-NOT-01: Notify ONLY current followers within the same tenant
    const followerIds = await followRepository.listFollowerIds(user.tenantId, user.id);
    if (followerIds.length > 0) {
      const notifs = followerIds.map((fid) => ({
        id: generateId('notif'),
        tenantId: user.tenantId,
        recipientUserId: fid,
        title: `${user.publicId} invited you`,
        body: `${restaurant.name} • ${cleanPoint} • ${deadlineMins}m window`,
        type: 'group_invite',
        groupId: createdGroup.id,
        read: false,
        createdAtMs: nowMs,
      }));
      await notificationRepository.createMany(notifs);

      await notificationRepository.enqueueOutbox({
        id: generateId('obx'),
        tenantId: user.tenantId,
        eventType: 'GROUP_CREATED',
        payload: {
          groupId: createdGroup.id,
          hostPublicId: user.publicId,
          recipientUserIds: followerIds,
          notifications: notifs,
        },
        status: 'pending',
        attempts: 0,
        nextAttemptAtMs: 0,
        createdAtMs: nowMs,
      });

      await recordAnalytics({
        tenantId: user.tenantId,
        event: 'invite_sent',
        userId: user.id,
        groupId: createdGroup.id,
        metadata: { recipientCount: followerIds.length },
      });
    }

    await recordAudit({
      tenantId: user.tenantId,
      actorId: user.id,
      actorPublicId: user.publicId,
      role: user.role,
      action: 'GROUP_CREATED',
      entityId: createdGroup.id,
      outcome: 'success',
      requestId,
    });

    await recordAnalytics({
      tenantId: user.tenantId,
      event: 'group_created',
      userId: user.id,
      groupId: createdGroup.id,
      metadata: { deadlineUtcMs },
    });

    return createdGroup.toObject();
  },

  async joinGroup({ user, groupId, items, requestId }) {
    const target = await groupRepository.findByIdInTenant(user.tenantId, groupId);
    if (!target) {
      throw notFound('Group not found in your campus tenant.');
    }

    const isHost = target.hostUserId === user.id;
    const isFollower = isHost
      ? true
      : Boolean(await followRepository.isFollowing(user.tenantId, user.id, target.hostUserId));

    if (!isFollower) {
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'GROUP_JOIN_REJECTED',
        entityId: target.id,
        outcome: 'denied',
        requestId,
        reason: 'Not a follower of host',
      });
      throw forbidden('Only followers of the group host can join.', 'NOT_A_FOLLOWER');
    }

    const resolvedItems = await resolveItemsFromCatalog(user.tenantId, target.restaurantId, items);
    const nowMs = Date.now();
    if (target.status !== 'open' || target.deadlineUtcMs <= nowMs) {
      throw conflict('Group has already closed at its deadline.', 'DEADLINE_PASSED');
    }

    const updated = await groupRepository.upsertParticipantBeforeDeadline(
      user.tenantId,
      groupId,
      user.id,
      resolvedItems,
      nowMs
    );

    if (!updated) {
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'GROUP_JOIN_REJECTED',
        entityId: target.id,
        outcome: 'denied',
        requestId,
        reason: 'Group deadline elapsed or closed',
      });
      throw conflict('Group has already closed at its deadline.', 'DEADLINE_PASSED');
    }

    await recordAudit({
      tenantId: user.tenantId,
      actorId: user.id,
      actorPublicId: user.publicId,
      role: user.role,
      action: 'GROUP_JOINED',
      entityId: target.id,
      outcome: 'success',
      requestId,
    });

    await recordAnalytics({
      tenantId: user.tenantId,
      event: 'group_joined',
      userId: user.id,
      groupId: target.id,
    });

    return updated;
  },

  async resolveHostAloneGroup({ user, groupId, action, requestId }) {
    const group = await groupRepository.findByIdInTenant(user.tenantId, groupId);
    if (!group) {
      throw notFound('Group not found.');
    }
    if (group.hostUserId !== user.id) {
      throw forbidden('Only the group host can resolve closure.');
    }

    if (action === 'cancel') {
      const cancelled = await groupRepository.cancelByHostAtomically(
        user.tenantId,
        groupId,
        user.id
      );
      if (!cancelled) {
        throw conflict('Group cannot be cancelled in its current state.', 'INVALID_STATE_TRANSITION');
      }
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'GROUP_CANCELLED_AT_CLOSURE',
        entityId: groupId,
        outcome: 'success',
        requestId,
      });
      return { group: cancelled };
    }

    const order = await this.confirmGroup({ user, groupId, requestId });
    const updatedGroup = await groupRepository.findByIdInTenant(user.tenantId, groupId);
    return { group: updatedGroup, order };
  },

  async confirmGroup({ user, groupId, requestId }) {
    const group = await groupRepository.findByIdInTenant(user.tenantId, groupId);
    if (!group) {
      throw notFound('Group not found.');
    }
    if (group.hostUserId !== user.id) {
      throw forbidden('Only the host can finalize and confirm this group order.');
    }
    if (group.status === GROUP_STATUS.CONFIRMED) {
      const existingOrder = await orderRepository.findByGroupIdInTenant(user.tenantId, group.id, {
        includeSecrets: true,
      });
      if (existingOrder) {
        return toOrderDtoForCustomer(existingOrder, user.id);
      }
      throw conflict('Group is already confirmed.');
    }
    if (group.status === GROUP_STATUS.CANCELLED) {
      throw conflict('Cancelled group cannot be confirmed.', 'INVALID_STATE_TRANSITION');
    }

    const participantsWithItems = group.participants.filter((p) => p.items && p.items.length > 0);
    if (participantsWithItems.length === 0) {
      throw badRequest('Add at least one item before confirming the group order.');
    }

    const confirmedGroup = await groupRepository.markConfirmedAtomically(
      user.tenantId,
      group.id,
      user.id,
      participantsWithItems
    );

    if (!confirmedGroup) {
      const existingOrder = await orderRepository.findByGroupIdInTenant(user.tenantId, group.id, {
        includeSecrets: true,
      });
      if (existingOrder) {
        return toOrderDtoForCustomer(existingOrder, user.id);
      }
      throw conflict('Group could not be confirmed.', 'INVALID_STATE_TRANSITION');
    }

    return orderService.createOrderFromGroup({
      group: confirmedGroup,
      hostUser: user,
      requestId,
    });
  },
};
