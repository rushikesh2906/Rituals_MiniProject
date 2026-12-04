import { authService } from '../services/authService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const authController = {
  listTenants: asyncHandler(async (_req, res) => {
    const data = await authService.listTenants();
    res.json({ success: true, data });
  }),

  adminBootstrapStatus: asyncHandler(async (_req, res) => {
    const data = await authService.getAdminBootstrapStatus();
    res.json({ success: true, data });
  }),

  bootstrapAdmin: asyncHandler(async (req, res) => {
    const data = await authService.bootstrapAdmin({
      ...req.body,
      requestId: req.requestId,
    });
    res.status(201).json({ success: true, data });
  }),

  register: asyncHandler(async (req, res) => {
    const data = await authService.registerWithEmail({
      ...req.body,
      requestId: req.requestId,
    });
    res.status(201).json({ success: true, data });
  }),

  registerWorker: asyncHandler(async (req, res) => {
    const data = await authService.registerWorkerWithEmail({
      ...req.body,
      requestId: req.requestId,
    });
    res.status(201).json({ success: true, data });
  }),

  loginOtp: asyncHandler(async (req, res) => {
    const data = await authService.requestLoginOtp({
      ...req.body,
      requestId: req.requestId,
    });
    res.json({ success: true, data });
  }),

  resendOtp: asyncHandler(async (req, res) => {
    const data = await authService.resendOtp({
      ...req.body,
      requestId: req.requestId,
    });
    res.json({ success: true, data });
  }),

  verifyOtp: asyncHandler(async (req, res) => {
    const data = await authService.verifyEmailOtp({
      ...req.body,
      requestId: req.requestId,
    });
    res.json({ success: true, data });
  }),

  refresh: asyncHandler(async (req, res) => {
    const data = await authService.refreshSession(req.body);
    res.json({ success: true, data });
  }),

  logout: asyncHandler(async (req, res) => {
    await authService.logout({
      user: req.auth.user,
      jti: req.auth.jti,
      refreshToken: req.body?.refreshToken,
      requestId: req.requestId,
    });
    res.json({ success: true });
  }),

  me: asyncHandler(async (req, res) => {
    const data = await authService.getMe(req.auth.user);
    res.json({ success: true, data });
  }),

  switchTenant: asyncHandler(async (req, res) => {
    const data = await authService.switchTenant({
      currentUser: req.auth.user,
      targetTenantId: req.body.tenantId,
      requestId: req.requestId,
    });
    res.json({ success: true, data });
  }),
};
