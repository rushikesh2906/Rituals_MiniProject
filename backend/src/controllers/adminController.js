import { adminService } from '../services/adminService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const adminController = {
  listUsers: asyncHandler(async (req, res) => {
    const data = await adminService.listUsers(req.auth.tenantId);
    res.json({ success: true, data });
  }),

  overview: asyncHandler(async (req, res) => {
    const data = await adminService.getOverview(req.auth.tenantId);
    res.json({ success: true, data });
  }),

  setUserStatus: asyncHandler(async (req, res) => {
    const data = await adminService.setUserStatus(
      req.auth.user,
      req.params.id,
      req.body.status,
      req.requestId
    );
    res.json({ success: true, data });
  }),

  setRestaurantActive: asyncHandler(async (req, res) => {
    const data = await adminService.setRestaurantActive(
      req.auth.user,
      req.params.id,
      req.body.active,
      req.requestId
    );
    res.json({ success: true, data });
  }),

  retryWorkerAssignment: asyncHandler(async (req, res) => {
    const data = await adminService.retryWorkerAssignment(
      req.auth.user,
      req.params.id,
      req.requestId
    );
    res.json({ success: true, data });
  }),

  setExtraCharge: asyncHandler(async (req, res) => {
    const data = await adminService.setExtraChargePaise(
      req.auth.user,
      req.body.extraChargePaise,
      req.requestId
    );
    res.json({ success: true, data });
  }),

  updateAd: asyncHandler(async (req, res) => {
    const data = await adminService.updateAd(
      req.auth.user,
      req.params.id,
      req.body,
      req.requestId
    );
    res.json({ success: true, data });
  }),

  submitIssue: asyncHandler(async (req, res) => {
    const data = await adminService.submitSupportIssue(
      req.auth.user,
      req.body.orderCode,
      req.body.description,
      req.requestId
    );
    res.status(201).json({ success: true, data });
  }),

  resolveIssue: asyncHandler(async (req, res) => {
    const data = await adminService.resolveSupportIssue(
      req.auth.user,
      req.params.id,
      req.requestId
    );
    res.json({ success: true, data });
  }),

  listAudit: asyncHandler(async (req, res) => {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    const data = await adminService.listAuditEvents(req.auth.tenantId, limit);
    res.json({ success: true, data });
  }),
};
