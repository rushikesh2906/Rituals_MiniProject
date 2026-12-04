import { Router } from 'express';
import { adminController } from '../controllers/adminController.js';
import { ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  setExtraChargeSchema,
  toggleRestaurantSchema,
  updateAdSchema,
  updateUserStatusSchema,
} from '../validators/adminValidators.js';

const router = Router();
router.use(authenticate, requireRole(ROLES.ADMIN));

router.get('/overview', adminController.overview);
router.get('/users', adminController.listUsers);
router.patch('/users/:id/status', validate(updateUserStatusSchema), adminController.setUserStatus);
router.patch(
  '/restaurants/:id/active',
  validate(toggleRestaurantSchema),
  adminController.setRestaurantActive
);
router.post('/orders/:id/retry-assignment', adminController.retryWorkerAssignment);
router.put('/charges', validate(setExtraChargeSchema), adminController.setExtraCharge);
router.patch('/ads/:id', validate(updateAdSchema), adminController.updateAd);
router.patch('/issues/:id/resolve', adminController.resolveIssue);
router.get('/audit', adminController.listAudit);

export default router;
