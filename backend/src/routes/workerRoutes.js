import { Router } from 'express';
import { fulfillmentController } from '../controllers/fulfillmentController.js';
import { ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { recordCashSchema, verifyDeliveryOtpSchema } from '../validators/orderValidators.js';

const router = Router();
router.use(authenticate);

router.get('/orders', requireRole(ROLES.WORKER), fulfillmentController.listWorkerOrders);
router.post('/orders/:id/coming', requireRole(ROLES.WORKER), fulfillmentController.markOrderComing);
router.post(
  '/orders/:id/verify-otp',
  requireRole(ROLES.WORKER),
  validate(verifyDeliveryOtpSchema),
  fulfillmentController.verifyDeliveryOtp
);
router.post(
  '/orders/:id/cash',
  requireRole(ROLES.WORKER, ROLES.ADMIN),
  validate(recordCashSchema),
  fulfillmentController.recordCash
);

export default router;
