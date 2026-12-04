import { Router } from 'express';
import { catalogController } from '../controllers/catalogController.js';
import { ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { uploadImageMiddleware, verifyUploadedImageMagicBytes } from '../middlewares/upload.js';

export const restaurantRouter = Router();
restaurantRouter.use(authenticate);
restaurantRouter.get('/', catalogController.browse);
restaurantRouter.get('/:id', catalogController.getRestaurant);

export const uploadRouter = Router();
uploadRouter.post(
  '/image',
  authenticate,
  requireRole(ROLES.MANAGER, ROLES.ADMIN),
  uploadImageMiddleware.single('image'),
  verifyUploadedImageMagicBytes,
  catalogController.uploadImage
);
