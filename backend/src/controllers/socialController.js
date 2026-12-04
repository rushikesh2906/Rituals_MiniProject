import { socialService } from '../services/socialService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const socialController = {
  lookupProfile: asyncHandler(async (req, res) => {
    const data = await socialService.lookupPublicProfile(
      req.auth.tenantId,
      req.query.publicId
    );
    res.json({ success: true, data });
  }),

  listFollowing: asyncHandler(async (req, res) => {
    const data = await socialService.listFollowing(req.auth.tenantId, req.auth.userId);
    res.json({ success: true, data });
  }),

  follow: asyncHandler(async (req, res) => {
    const data = await socialService.followUser(
      req.auth.tenantId,
      req.auth.userId,
      req.body.targetUserId
    );
    res.status(201).json({ success: true, data });
  }),

  unfollow: asyncHandler(async (req, res) => {
    await socialService.unfollowUser(
      req.auth.tenantId,
      req.auth.userId,
      req.params.targetUserId
    );
    res.json({ success: true });
  }),
};
