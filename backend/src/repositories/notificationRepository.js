import { NotificationModel } from '../models/Notification.js';
import { OutboxEventModel } from '../models/OutboxEvent.js';

export const notificationRepository = {
  createMany(docs) {
    if (!docs || docs.length === 0) return [];
    return NotificationModel.insertMany(docs);
  },

  listForUserInTenant(tenantId, userId, limit = 50) {
    return NotificationModel.find({ tenantId, recipientUserId: userId })
      .sort({ createdAtMs: -1 })
      .limit(limit)
      .lean();
  },

  markAllReadForUserInTenant(tenantId, userId) {
    return NotificationModel.updateMany(
      { tenantId, recipientUserId: userId, read: false },
      { $set: { read: true } }
    );
  },

  enqueueOutbox(doc) {
    return OutboxEventModel.create(doc);
  },

  async claimDueOutboxEvent(nowMs) {
    const candidates = await OutboxEventModel.find({ status: 'pending' })
      .sort({ createdAtMs: 1 })
      .lean();
    const due = candidates.find((event) => event.nextAttemptAtMs <= nowMs);
    if (!due) return null;
    return OutboxEventModel.findOneAndUpdate(
      { id: due.id, status: 'pending' },
      { $set: { status: 'processing' } },
      { new: true }
    ).lean();
  },

  markOutboxSent(id) {
    return OutboxEventModel.updateOne({ id }, { $set: { status: 'sent' } });
  },

  markOutboxRetryOrFailed(id, attempts, nextAttemptAtMs, lastError, maxAttempts = 5) {
    const failed = attempts >= maxAttempts;
    return OutboxEventModel.updateOne(
      { id },
      {
        $set: {
          status: failed ? 'failed' : 'pending',
          attempts,
          nextAttemptAtMs,
          lastError,
        },
      }
    );
  },
};
