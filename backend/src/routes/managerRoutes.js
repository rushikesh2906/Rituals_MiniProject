import { Router } from 'express';
import { catalogController } from '../controllers/catalogController.js';
import { fulfillmentController } from '../controllers/fulfillmentController.js';
import { ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { createProductSchema, updateProductSchema } from '../validators/orderValidators.js';

const router = Router();
router.use(authenticate, requireRole(ROLES.MANAGER));

router.get('/products', catalogController.listManagerProducts);
router.post('/products', validate(createProductSchema), catalogController.createProduct);
router.patch('/products/:id', validate(updateProductSchema), catalogController.updateProduct);

router.get('/orders', fulfillmentController.listManagerOrders);
router.post('/orders/:id/pack', fulfillmentController.markOrderPacked);

export default router;
