import { notificationRepository } from '../repositories/notificationRepository.js';

export const notificationService = {
  async listForUser(tenantId, userId) {
    return notificationRepository.listForUserInTenant(tenantId, userId);
  },

  async markAllRead(tenantId, userId) {
    await notificationRepository.markAllReadForUserInTenant(tenantId, userId);
  },
};
