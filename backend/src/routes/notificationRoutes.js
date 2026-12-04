import { Router } from 'express';
import { adminController } from '../controllers/adminController.js';
import { notificationController } from '../controllers/notificationController.js';
import { ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { createIssueSchema } from '../validators/adminValidators.js';

export const notificationRouter = Router();
notificationRouter.use(authenticate);
notificationRouter.get('/', notificationController.list);
notificationRouter.post('/read', notificationController.markRead);

export const issueRouter = Router();
issueRouter.use(authenticate, requireRole(ROLES.CUSTOMER));
issueRouter.post('/', validate(createIssueSchema), adminController.submitIssue);
