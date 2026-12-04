import { Router } from 'express';
import { catalogController } from '../controllers/catalogController.js';
import { ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { uploadImageMiddleware, verifyUploadedImageMagicBytes } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';
import { publicCatalogQuerySchema } from '../validators/catalogValidators.js';

export const restaurantRouter = Router();
restaurantRouter.get(
  '/public',
  validate(publicCatalogQuerySchema, 'query'),
  catalogController.browsePublic
);
restaurantRouter.use(authenticate);
restaurantRouter.get('/', catalogController.browse);
restaurantRouter.get('/:id', catalogController.getRestaurant);

export const uploadRouter = Router();
uploadRouter.get('/:id', catalogController.getUploadedImage);
uploadRouter.post(
  '/image',
  authenticate,
  requireRole(ROLES.MANAGER, ROLES.ADMIN),
  uploadImageMiddleware.single('image'),
  verifyUploadedImageMagicBytes,
  catalogController.uploadImage
);
