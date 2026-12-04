import { groupService } from '../services/groupService.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const groupController = {
  listEligible: asyncHandler(async (req, res) => {
    const data = await groupService.listEligibleGroups(req.auth.user);
    res.json({ success: true, data });
  }),

  create: asyncHandler(async (req, res) => {
    const data = await groupService.createGroup({
      user: req.auth.user,
      ...req.body,
      requestId: req.requestId,
    });
    res.status(201).json({ success: true, data });
  }),

  join: asyncHandler(async (req, res) => {
    const data = await groupService.joinGroup({
      user: req.auth.user,
      groupId: req.params.id,
      items: req.body.items,
      requestId: req.requestId,
    });
    res.json({ success: true, data });
  }),

  resolve: asyncHandler(async (req, res) => {
    const data = await groupService.resolveHostAloneGroup({
      user: req.auth.user,
      groupId: req.params.id,
      action: req.body.action,
      requestId: req.requestId,
    });
    res.json({ success: true, data });
  }),

  confirm: asyncHandler(async (req, res) => {
    const data = await groupService.confirmGroup({
      user: req.auth.user,
      groupId: req.params.id,
      requestId: req.requestId,
    });
    res.status(201).json({ success: true, data });
  }),
};
