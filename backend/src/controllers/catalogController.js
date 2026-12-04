import { catalogService } from '../services/catalogService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const catalogController = {
  browsePublic: asyncHandler(async (req, res) => {
    const data = await catalogService.browsePublicCatalog(req.query.tenantId);
    res.json({ success: true, data });
  }),

  browse: asyncHandler(async (req, res) => {
    const data = await catalogService.browseTenantCatalog(req.auth.tenantId);
    res.json({ success: true, data });
  }),

  getRestaurant: asyncHandler(async (req, res) => {
    const data = await catalogService.getRestaurantDetails(req.auth.tenantId, req.params.id);
    res.json({ success: true, data });
  }),

  listManagerProducts: asyncHandler(async (req, res) => {
    const data = await catalogService.listManagerProducts(req.auth.user);
    res.json({ success: true, data });
  }),

  createProduct: asyncHandler(async (req, res) => {
    const data = await catalogService.createProduct({
      user: req.auth.user,
      ...req.body,
      requestId: req.requestId,
    });
    res.status(201).json({ success: true, data });
  }),

  updateProduct: asyncHandler(async (req, res) => {
    const data = await catalogService.updateProduct({
      user: req.auth.user,
      productId: req.params.id,
      updates: req.body,
      requestId: req.requestId,
    });
    res.json({ success: true, data });
  }),

  uploadImage: asyncHandler(async (req, res) => {
    const imageUrl = `/uploads/tenants/${req.auth.tenantId}/${req.file.filename}`;
    res.status(201).json({
      success: true,
      data: {
        imageUrl,
        filename: req.file.filename,
        size: req.file.size,
      },
    });
  }),
};
