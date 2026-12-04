import { notificationService } from '../services/notificationService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const notificationController = {
  list: asyncHandler(async (req, res) => {
    const data = await notificationService.listForUser(req.auth.tenantId, req.auth.userId);
    res.json({ success: true, data });
  }),

  markRead: asyncHandler(async (req, res) => {
    await notificationService.markAllRead(req.auth.tenantId, req.auth.userId);
    res.json({ success: true });
  }),
};
