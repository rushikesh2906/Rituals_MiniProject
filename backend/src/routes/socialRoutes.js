import { Router } from 'express';
import { socialController } from '../controllers/socialController.js';
import { ROLES } from '../constants/index.js';
import { authenticate, requireRole } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { followSchema, lookupQuerySchema } from '../validators/authValidators.js';

export const userRouter = Router();
userRouter.use(authenticate);
userRouter.get('/lookup', validate(lookupQuerySchema, 'query'), socialController.lookupProfile);

export const followRouter = Router();
followRouter.use(authenticate, requireRole(ROLES.CUSTOMER));
followRouter.get('/', socialController.listFollowing);
followRouter.post('/', validate(followSchema), socialController.follow);
followRouter.delete('/:targetUserId', socialController.unfollow);
