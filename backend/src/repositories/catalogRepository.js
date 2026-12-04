import { ProductModel } from '../models/Product.js';
import { RestaurantModel } from '../models/Restaurant.js';

export const catalogRepository = {
  listRestaurantsInTenant(tenantId, { activeOnly = false } = {}) {
    const query = activeOnly ? { tenantId, active: true } : { tenantId };
    return RestaurantModel.find(query).sort({ name: 1 }).lean();
  },

  findRestaurantInTenant(tenantId, restaurantId, { activeOnly = false } = {}) {
    const query = activeOnly
      ? { id: restaurantId, tenantId, active: true }
      : { id: restaurantId, tenantId };
    return RestaurantModel.findOne(query).lean();
  },

  toggleRestaurantActive(tenantId, restaurantId, active) {
    return RestaurantModel.findOneAndUpdate(
      { id: restaurantId, tenantId },
      { $set: { active } },
      { new: true }
    ).lean();
  },

  listProductsInTenant(tenantId, { restaurantId, activeOnly = false } = {}) {
    const query = { tenantId };
    if (restaurantId) query.restaurantId = restaurantId;
    if (activeOnly) query.active = true;
    return ProductModel.find(query).sort({ createdAt: -1 }).lean();
  },

  findProductInTenant(tenantId, productId) {
    return ProductModel.findOne({ id: productId, tenantId }).lean();
  },

  findProductsByIdsInTenant(tenantId, restaurantId, productIds) {
    return ProductModel.collection
      .find({ tenantId, restaurantId, id: { $in: productIds } })
      .toArray();
  },

  createProduct(doc) {
    return ProductModel.create(doc);
  },

  updateProductInTenant(tenantId, productId, restaurantId, updates) {
    return ProductModel.findOneAndUpdate(
      { id: productId, tenantId, restaurantId },
      { $set: updates },
      { new: true }
    ).lean();
  },
};
