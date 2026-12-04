import { Router } from 'express';
import { cartController } from '../controllers/cartController.js';
import { ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { saveCartSchema } from '../validators/cartValidators.js';

const router = Router();
router.use(authenticate, requireRole(ROLES.CUSTOMER));

router.get('/', cartController.get);
router.put('/', validate(saveCartSchema), cartController.save);

export default router;
