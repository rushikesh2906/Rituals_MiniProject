import { orderService } from '../services/orderService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const orderController = {
  validateCart: asyncHandler(async (req, res) => {
    const data = await orderService.validateCart({
      tenantId: req.auth.tenantId,
      restaurantId: req.body.restaurantId,
      items: req.body.items,
    });
    res.json({ success: true, data });
  }),

  createIndividual: asyncHandler(async (req, res) => {
    const result = await orderService.createIndividualOrder({
      user: req.auth.user,
      ...req.body,
      requestId: req.requestId,
    });
    res.status(result.replayed ? 200 : 201).json({ success: true, data: result.order });
  }),

  listMine: asyncHandler(async (req, res) => {
    const data = await orderService.listCustomerOrders(req.auth.user);
    res.json({ success: true, data });
  }),

  getMine: asyncHandler(async (req, res) => {
    const data = await orderService.getCustomerOrderById(req.auth.user, req.params.id);
    res.json({ success: true, data });
  }),
};
