import { adminRepository } from '../repositories/adminRepository.js';
import { catalogRepository } from '../repositories/catalogRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { generateId } from '../utils/crypto.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { recordAudit } from './auditService.js';

async function browseTenantCatalog(tenantId) {
  const [restaurants, products, config, activeAd] = await Promise.all([
    catalogRepository.listRestaurantsInTenant(tenantId, { activeOnly: true }),
    catalogRepository.listProductsInTenant(tenantId, { activeOnly: true }),
    adminRepository.getCampusConfig(tenantId),
    adminRepository.findActiveAdInTenant(tenantId),
  ]);
  return {
    restaurants,
    products,
    extraChargePaise: config.extraChargePaise ?? 0,
    activeAd: activeAd ?? null,
  };
}

export const catalogService = {
  async browseTenantCatalog(tenantId) {
    return browseTenantCatalog(tenantId);
  },

  async browsePublicCatalog(tenantId) {
    if (!(await userRepository.findTenantById(tenantId))) {
      throw badRequest('Selected college campus tenant does not exist.', 'INVALID_TENANT');
    }
    const [restaurants, products] = await Promise.all([
      catalogRepository.listRestaurantsInTenant(tenantId, { activeOnly: true }),
      catalogRepository.listProductsInTenant(tenantId, { activeOnly: true }),
    ]);
    return { restaurants, products };
  },

  async getRestaurantDetails(tenantId, restaurantId) {
    const restaurant = await catalogRepository.findRestaurantInTenant(tenantId, restaurantId, {
      activeOnly: true,
    });
    if (!restaurant) {
      throw notFound('Restaurant not found in your campus tenant.');
    }
    const products = await catalogRepository.listProductsInTenant(tenantId, {
      restaurantId,
      activeOnly: true,
    });
    return { restaurant, products };
  },

  async listManagerProducts(user) {
    if (!user.restaurantId) {
      throw forbidden('No restaurant assigned to manager.');
    }
    return catalogRepository.listProductsInTenant(user.tenantId, {
      restaurantId: user.restaurantId,
      activeOnly: false,
    });
  },

  async createProduct({ user, restaurantId, name, description, pricePaise, imageUrl, requestId }) {
    const targetRestaurantId = restaurantId || user.restaurantId;
    if (!user.restaurantId || targetRestaurantId !== user.restaurantId) {
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'PRODUCT_CREATE_DENIED',
        entityId: targetRestaurantId || 'unknown',
        outcome: 'denied',
        requestId,
      });
      throw forbidden('Unauthorized: manager can only edit own restaurant.');
    }

    const restaurant = await catalogRepository.findRestaurantInTenant(
      user.tenantId,
      user.restaurantId
    );
    if (!restaurant) {
      throw notFound('Assigned restaurant not found.');
    }

    if (!Number.isInteger(pricePaise) || pricePaise <= 0) {
      throw badRequest('Price must be a positive integer in paise.');
    }

    const created = await catalogRepository.createProduct({
      id: generateId('prod'),
      restaurantId: user.restaurantId,
      tenantId: user.tenantId,
      name: name.trim(),
      description: (description || '').trim() || 'Freshly prepared campus kitchen item.',
      pricePaise,
      ...(imageUrl ? { imageUrl } : {}),
      active: true,
    });

    await recordAudit({
      tenantId: user.tenantId,
      actorId: user.id,
      actorPublicId: user.publicId,
      role: user.role,
      action: 'PRODUCT_CREATED',
      entityId: created.id,
      outcome: 'success',
      requestId,
    });

    return created.toObject();
  },

  async updateProduct({ user, productId, updates, requestId }) {
    const existing = await catalogRepository.findProductInTenant(user.tenantId, productId);
    if (!existing) {
      throw notFound('Product not found.');
    }
    if (!user.restaurantId || existing.restaurantId !== user.restaurantId) {
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'PRODUCT_UPDATE_DENIED',
        entityId: productId,
        outcome: 'denied',
        requestId,
      });
      throw forbidden('Unauthorized: cannot edit another restaurant catalog.');
    }

    const updated = await catalogRepository.updateProductInTenant(
      user.tenantId,
      productId,
      user.restaurantId,
      updates
    );

    await recordAudit({
      tenantId: user.tenantId,
      actorId: user.id,
      actorPublicId: user.publicId,
      role: user.role,
      action: 'PRODUCT_UPDATED',
      entityId: productId,
      outcome: 'success',
      requestId,
    });

    return updated;
  },
};
