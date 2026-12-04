import { Router } from 'express';
import { getDbState } from '../config/database.js';
import { authController } from '../controllers/authController.js';
import adminRoutes from './adminRoutes.js';
import authRoutes from './authRoutes.js';
import cartRoutes from './cartRoutes.js';
import { restaurantRouter, uploadRouter } from './catalogRoutes.js';
import groupRoutes from './groupRoutes.js';
import managerRoutes from './managerRoutes.js';
import { issueRouter, notificationRouter } from './notificationRoutes.js';
import orderRoutes from './orderRoutes.js';
import { followRouter, userRouter } from './socialRoutes.js';
import workerRoutes from './workerRoutes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.json({
    success: true,
    status: 'ok',
    db: getDbState(),
    timestampMs: Date.now(),
  });
});

router.get('/tenants', authController.listTenants);
router.use('/auth', authRoutes);
router.use('/cart', cartRoutes);
router.use('/users', userRouter);
router.use('/follows', followRouter);
router.use('/restaurants', restaurantRouter);
router.use('/uploads', uploadRouter);
router.use('/groups', groupRoutes);
router.use('/orders', orderRoutes);
router.use('/manager', managerRoutes);
router.use('/worker', workerRoutes);
router.use('/admin', adminRoutes);
router.use('/notifications', notificationRouter);
router.use('/issues', issueRouter);

export default router;
