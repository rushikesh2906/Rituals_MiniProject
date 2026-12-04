import { fulfillmentService } from '../services/fulfillmentService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const fulfillmentController = {
  listManagerOrders: asyncHandler(async (req, res) => {
    const data = await fulfillmentService.listManagerOrders(req.auth.user);
    res.json({ success: true, data });
  }),

  markOrderPacked: asyncHandler(async (req, res) => {
    const data = await fulfillmentService.markOrderPacked(
      req.auth.user,
      req.params.id,
      req.requestId
    );
    res.json({ success: true, data });
  }),

  listWorkerOrders: asyncHandler(async (req, res) => {
    const data = await fulfillmentService.listWorkerOrders(req.auth.user);
    res.json({ success: true, data });
  }),

  markOrderComing: asyncHandler(async (req, res) => {
    const data = await fulfillmentService.markOrderComing(
      req.auth.user,
      req.params.id,
      req.requestId
    );
    res.json({ success: true, data });
  }),

  verifyDeliveryOtp: asyncHandler(async (req, res) => {
    const data = await fulfillmentService.verifyDeliveryOtp(
      req.auth.user,
      req.params.id,
      req.body.otp,
      req.requestId
    );
    res.json({ success: true, data });
  }),

  recordCash: asyncHandler(async (req, res) => {
    const data = await fulfillmentService.recordCashCollection(
      req.auth.user,
      req.params.id,
      req.body.status,
      req.body.amountPaise,
      req.requestId
    );
    res.json({ success: true, data });
  }),
};
