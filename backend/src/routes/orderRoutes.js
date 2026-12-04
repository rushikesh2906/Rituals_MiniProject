import { Router } from 'express';
import { orderController } from '../controllers/orderController.js';
import { ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { individualCheckoutSchema, validateCartSchema } from '../validators/orderValidators.js';

const router = Router();
router.use(authenticate, requireRole(ROLES.CUSTOMER));

router.post('/validate-cart', validate(validateCartSchema), orderController.validateCart);
router.post('/individual', validate(individualCheckoutSchema), orderController.createIndividual);
router.get('/', orderController.listMine);
router.get('/:id', orderController.getMine);

export default router;
