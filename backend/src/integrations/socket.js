import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { USER_STATUS } from '../constants/index.js';
import { UserModel } from '../models/User.js';

let ioInstance = null;

export function getUserRoom(tenantId, userId) {
  return `tenant:${tenantId}:user:${userId}`;
}

export function getTenantRoom(tenantId) {
  return `tenant:${tenantId}`;
}

export function initSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigins,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (typeof socket.handshake.headers?.authorization === 'string' &&
        socket.handshake.headers.authorization.startsWith('Bearer ')
          ? socket.handshake.headers.authorization.slice(7).trim()
          : '');
      if (!token) {
        return next(new Error('Unauthorized'));
      }
      const payload = jwt.verify(token, env.jwtAccessSecret);
      const user = await UserModel.findOne({ id: payload.sub }).lean();
      if (!user || user.status !== USER_STATUS.ACTIVE || !user.emailVerified) {
        return next(new Error('Forbidden'));
      }
      socket.data.auth = {
        userId: user.id,
        tenantId: user.tenantId,
        role: user.role,
      };
      return next();
    } catch {
      return next(new Error('Unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, tenantId } = socket.data.auth;
    socket.join(getTenantRoom(tenantId));
    socket.join(getUserRoom(tenantId, userId));
    logger.info('Socket connected', { userId, tenantId, socketId: socket.id });
  });

  ioInstance = io;
  return io;
}

export function emitToUser(tenantId, userId, event, data) {
  if (!ioInstance) return;
  ioInstance.to(getUserRoom(tenantId, userId)).emit(event, data);
}

export function emitToTenant(tenantId, event, data) {
  if (!ioInstance) return;
  ioInstance.to(getTenantRoom(tenantId)).emit(event, data);
}
