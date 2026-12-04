import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { USER_STATUS } from '../constants/index.js';
import { UserModel } from '../models/User.js';
import { forbidden, unauthorized } from '../utils/errors.js';

export async function authenticate(req, _res, next) {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      return next(unauthorized('Missing bearer token.', 'UNAUTHORIZED'));
    }
    const token = header.slice(7).trim();
    let payload;
    try {
      payload = jwt.verify(token, env.jwtAccessSecret);
    } catch (err) {
      if (err?.name === 'TokenExpiredError') {
        return next(unauthorized('Access token expired.', 'TOKEN_EXPIRED'));
      }
      return next(unauthorized('Invalid access token.', 'UNAUTHORIZED'));
    }

    const user = await UserModel.findOne({ id: payload.sub }).lean();
    if (!user) {
      return next(unauthorized('User account no longer exists.', 'UNAUTHORIZED'));
    }
    if (user.status === USER_STATUS.SUSPENDED) {
      return next(forbidden('Account is suspended by administrator.', 'ACCOUNT_SUSPENDED'));
    }
    if (!user.emailVerified || user.status === USER_STATUS.PENDING) {
      return next(forbidden('Email OTP verification is required.', 'EMAIL_NOT_VERIFIED'));
    }

    // Architecture Section 04: Reject forged tenant header if mismatched with verified membership
    const headerTenant = req.headers['x-tenant-id'];
    if (typeof headerTenant === 'string' && headerTenant.trim() && headerTenant.trim() !== user.tenantId) {
      return next(forbidden('Tenant header does not match verified membership.', 'TENANT_MISMATCH'));
    }

    req.auth = {
      userId: user.id,
      publicId: user.publicId,
      role: user.role,
      tenantId: user.tenantId,
      restaurantId: user.restaurantId,
      jti: payload.jti,
      user,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.auth) {
      return next(unauthorized('Authentication required.'));
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return next(forbidden('Insufficient role permissions for this resource.'));
    }
    return next();
  };
}
