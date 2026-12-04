import { CartModel } from '../models/Cart.js';

export const cartRepository = {
  findForUser(tenantId, userId) {
    return CartModel.findOne({ tenantId, userId }).lean();
  },

  saveForUser(tenantId, userId, cart) {
    const update = {
      $set: {
        restaurantId: cart.restaurantId,
        mode: cart.mode,
        meetingPoint: cart.meetingPoint,
        items: cart.items,
        lastValidatedPriceSnapshot: cart.lastValidatedPriceSnapshot,
      },
      $setOnInsert: { tenantId, userId },
    };
    if (cart.groupId) update.$set.groupId = cart.groupId;
    else update.$unset = { groupId: '' };

    return CartModel.findOneAndUpdate(
      { tenantId, userId },
      update,
      { upsert: true, new: true, runValidators: true }
    ).lean();
  },
};
