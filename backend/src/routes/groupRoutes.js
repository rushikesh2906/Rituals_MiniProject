import { Router } from 'express';
import { groupController } from '../controllers/groupController.js';
import { ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  createGroupSchema,
  joinGroupSchema,
  resolveGroupSchema,
} from '../validators/orderValidators.js';

const router = Router();
router.use(authenticate, requireRole(ROLES.CUSTOMER));

router.get('/', groupController.listEligible);
router.post('/', validate(createGroupSchema), groupController.create);
router.post('/:id/join', validate(joinGroupSchema), groupController.join);
router.post('/:id/resolve', validate(resolveGroupSchema), groupController.resolve);
router.post('/:id/confirm', groupController.confirm);

export default router;
