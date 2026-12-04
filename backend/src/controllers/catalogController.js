import { catalogService } from '../services/catalogService.js';
import { uploadService } from '../services/uploadService.js';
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
    const image = await uploadService.saveImage(req.file, req.auth.tenantId);
    const imageUrl = `/api/v1/uploads/${image.id}`;
    res.status(201).json({
      success: true,
      data: {
        imageUrl,
        filename: image.filename,
        size: image.size,
      },
    });
  }),

  getUploadedImage: asyncHandler(async (req, res, next) => {
    const image = await uploadService.findImage(req.params.id);
    res.set('Content-Type', image.contentType || image.metadata?.contentType || 'application/octet-stream');
    res.set('Cache-Control', 'public, max-age=31536000, immutable');
    const stream = uploadService.openImageStream(image._id);
    stream.on('error', next);
    stream.pipe(res);
  }),
};
