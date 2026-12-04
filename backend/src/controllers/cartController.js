import { cartService } from '../services/cartService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const cartController = {
  get: asyncHandler(async (req, res) => {
    const data = await cartService.getUserCart(req.auth.tenantId, req.auth.userId);
    res.json({ success: true, data });
  }),

  save: asyncHandler(async (req, res) => {
    const data = await cartService.saveUserCart(
      req.auth.tenantId,
      req.auth.userId,
      req.body
    );
    res.json({ success: true, data });
  }),
};
