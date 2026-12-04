import { cartRepository } from '../repositories/cartRepository.js';

function emptyCart(tenantId, userId) {
  return {
    tenantId,
    userId,
    restaurantId: '',
    mode: 'individual',
    meetingPoint: '',
    items: [],
    lastValidatedPriceSnapshot: {},
  };
}

export const cartService = {
  async getUserCart(tenantId, userId) {
    return (await cartRepository.findForUser(tenantId, userId)) ?? emptyCart(tenantId, userId);
  },

  saveUserCart(tenantId, userId, cart) {
    return cartRepository.saveForUser(tenantId, userId, cart);
  },
};
