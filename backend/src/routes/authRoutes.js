import { Router } from 'express';
import { authController } from '../controllers/authController.js';
import { authenticate } from '../middlewares/auth.js';
import { authOtpRateLimiter } from '../middlewares/rateLimiters.js';
import { validate } from '../middlewares/validate.js';
import {
  loginOtpSchema,
  bootstrapAdminSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
  registerWorkerSchema,
  resendOtpSchema,
  switchTenantSchema,
  verifyOtpSchema,
} from '../validators/authValidators.js';

const router = Router();

router.get('/admin-bootstrap-status', authController.adminBootstrapStatus);
router.post(
  '/bootstrap-admin',
  authOtpRateLimiter,
  validate(bootstrapAdminSchema),
  authController.bootstrapAdmin
);
router.post('/register', authOtpRateLimiter, validate(registerSchema), authController.register);
router.post(
  '/register-worker',
  authOtpRateLimiter,
  validate(registerWorkerSchema),
  authController.registerWorker
);
router.post('/login-otp', authOtpRateLimiter, validate(loginOtpSchema), authController.loginOtp);
router.post('/resend-otp', authOtpRateLimiter, validate(resendOtpSchema), authController.resendOtp);
router.post('/verify-otp', authOtpRateLimiter, validate(verifyOtpSchema), authController.verifyOtp);
router.post('/refresh', validate(refreshSchema), authController.refresh);
router.post('/logout', authenticate, validate(logoutSchema), authController.logout);
router.get('/me', authenticate, authController.me);
router.post('/switch-tenant', authenticate, validate(switchTenantSchema), authController.switchTenant);

export default router;
