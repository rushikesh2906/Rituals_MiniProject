import { logger } from '../config/logger.js';
import { emitToUser } from '../integrations/socket.js';
import { groupRepository } from '../repositories/groupRepository.js';
import { notificationRepository } from '../repositories/notificationRepository.js';
import { generateId } from '../utils/crypto.js';

/**
 * Closes all open groups whose deadlineUtcMs <= nowMs.
 * Never silently converts host-alone groups; sets status = closed_awaiting_host.
 * Runs at startup (recovery) and periodically via setInterval.
 */
export async function runDeadlineSweep(nowMs = Date.now()) {
  const expired = await groupRepository.findExpiredOpenGroups(nowMs);
  let closedCount = 0;

  for (const g of expired) {
    const transitioned = await groupRepository.transitionOpenToClosedAtomically(g.id, nowMs);
    if (!transitioned) continue;

    closedCount += 1;
    const isHostAlone = transitioned.participants.length <= 1;
    const notif = {
      id: generateId('notif'),
      tenantId: transitioned.tenantId,
      recipientUserId: transitioned.hostUserId,
      title: isHostAlone
        ? `Group deadline reached (solo)`
        : `Group deadline reached (${transitioned.participants.length} joined)`,
      body: isHostAlone
        ? `${transitioned.title} closed with only you. Confirm solo order or cancel.`
        : `${transitioned.title} closed. Review and freeze totals to place order.`,
      type: 'system',
      groupId: transitioned.id,
      read: false,
      createdAtMs: nowMs,
    };

    await notificationRepository.createMany([notif]);
    await notificationRepository.enqueueOutbox({
      id: generateId('obx'),
      tenantId: transitioned.tenantId,
      eventType: 'GROUP_CLOSED',
      payload: {
        groupId: transitioned.id,
        hostUserId: transitioned.hostUserId,
        notification: notif,
      },
      status: 'pending',
      attempts: 0,
      nextAttemptAtMs: 0,
      createdAtMs: nowMs,
    });

    emitToUser(transitioned.tenantId, transitioned.hostUserId, 'group:closed', {
      groupId: transitioned.id,
      status: transitioned.status,
      participantCount: transitioned.participants.length,
    });
  }

  return closedCount;
}

export function startDeadlineWorker(intervalMs = 5000) {
  runDeadlineSweep().catch((err) => {
    logger.error('Startup deadline recovery failed', { errorMessage: err.message });
  });

  const timer = setInterval(() => {
    runDeadlineSweep().catch((err) => {
      logger.error('Deadline sweep tick failed', { errorMessage: err.message });
    });
  }, intervalMs);

  timer.unref?.();
  return timer;
}
