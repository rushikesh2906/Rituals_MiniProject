import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { EMAIL_OTP_TTL_MS, ROLES, USER_STATUS } from '../constants/index.js';
import { notificationRepository } from '../repositories/notificationRepository.js';
import { userRepository } from '../repositories/userRepository.js';
import { generateId, generateNumericOtp, sha256, timingSafeEqualStr } from '../utils/crypto.js';
import { badRequest, conflict, forbidden, unauthorized } from '../utils/errors.js';
import { recordAnalytics, recordAudit } from './auditService.js';

export function toUserDto(user) {
  return {
    id: user.id,
    publicId: user.publicId,
    name: user.name,
    initials: user.initials,
    email: user.email,
    role: user.role,
    tenantId: user.tenantId,
    status: user.status,
    emailVerified: user.emailVerified,
    ...(user.restaurantId ? { restaurantId: user.restaurantId } : {}),
  };
}

function normalizePublicId(raw) {
  const clean = raw.trim().toLowerCase();
  return clean.startsWith('@') ? clean : `@${clean}`;
}

function computeInitials(name) {
  return (
    name
      .trim()
      .split(/\s+/)
      .map((s) => s[0]?.toUpperCase() ?? '')
      .slice(0, 2)
      .join('') || 'ST'
  );
}

async function issueTokensForUser(user) {
  const jti = generateId('ses');
  const accessToken = jwt.sign(
    {
      sub: user.id,
      role: user.role,
      tenantId: user.tenantId,
      jti,
    },
    env.jwtAccessSecret,
    { expiresIn: env.jwtAccessTtl }
  );

  const decoded = jwt.decode(accessToken);
  const jwtExpiresAtMs = decoded?.exp ? decoded.exp * 1000 : Date.now() + 15 * 60 * 1000;

  const refreshSecretToken = jwt.sign(
    { sub: user.id, jti, tenantId: user.tenantId },
    env.jwtRefreshSecret,
    { expiresIn: `${env.jwtRefreshTtlDays}d` }
  );

  await userRepository.createRefreshSession({
    jti,
    userId: user.id,
    tenantId: user.tenantId,
    tokenHash: sha256(refreshSecretToken),
    revoked: false,
    expiresAtMs: Date.now() + env.jwtRefreshTtlDays * 24 * 60 * 60 * 1000,
    createdAtMs: Date.now(),
  });

  return { accessToken, refreshToken: refreshSecretToken, jwtExpiresAtMs };
}

async function createAndQueueOtp(user, purpose) {
  await userRepository.invalidatePreviousOtps(user.id);
  const otp = generateNumericOtp(6);
  const expiresAtMs = Date.now() + EMAIL_OTP_TTL_MS;

  await userRepository.createOtpChallenge({
    id: generateId('otp'),
    userId: user.id,
    tenantId: user.tenantId,
    email: user.email,
    purpose,
    codeHash: sha256(otp),
    expiresAtMs,
    used: false,
    attempts: 0,
    createdAtMs: Date.now(),
  });

  await notificationRepository.enqueueOutbox({
    id: generateId('obx'),
    tenantId: user.tenantId,
    eventType: 'SEND_EMAIL_OTP',
    payload: {
      userId: user.id,
      email: user.email,
      name: user.name,
      purpose,
      expiresAtMs,
      // In production SMTP mode, pass short-lived OTP or use SMTP directly; never logged by logger
      otpPlaintextForSmtp: env.smtp.host ? otp : undefined,
    },
    status: 'pending',
    attempts: 0,
    nextAttemptAtMs: 0,
    createdAtMs: Date.now(),
  });

  return { otp, expiresAtMs };
}

async function createPendingUser({
  name,
  email,
  publicId,
  password,
  tenantId,
  role,
  requestId,
  isBootstrapAdmin = false,
}) {
  const cleanEmail = email.trim().toLowerCase();
  const cleanPublicId = normalizePublicId(publicId);

  const tenant = await userRepository.findTenantById(tenantId);
  if (!tenant) {
    throw badRequest('Selected college campus tenant does not exist.', 'INVALID_TENANT');
  }

  const existingEmail = await userRepository.findByEmail(cleanEmail);
  if (existingEmail) {
    throw conflict('Email already registered.', 'EMAIL_TAKEN');
  }

  const existingPublicId = await userRepository.findByPublicIdInTenant(tenantId, cleanPublicId);
  if (existingPublicId) {
    throw conflict('Public ID already claimed in this campus.', 'PUBLIC_ID_TAKEN');
  }

  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  let created;
  try {
    created = await userRepository.createUser({
      id: generateId('u'),
      publicId: cleanPublicId,
      name: name.trim(),
      initials: computeInitials(name),
      email: cleanEmail,
      passwordHash,
      role,
      tenantId,
      status: USER_STATUS.PENDING,
      emailVerified: false,
      ...(isBootstrapAdmin ? { isBootstrapAdmin: true } : {}),
    });
  } catch (error) {
    if (isBootstrapAdmin && error?.code === 11000 && error?.keyPattern?.isBootstrapAdmin) {
      throw conflict('First administrator setup has already been claimed.', 'ADMIN_BOOTSTRAP_CLAIMED');
    }
    throw error;
  }

  const { otp, expiresAtMs } = await createAndQueueOtp(created, 'register');
  await recordAudit({
    tenantId,
    actorId: created.id,
    actorPublicId: created.publicId,
    role: created.role,
    action: isBootstrapAdmin ? 'ADMIN_BOOTSTRAP_PENDING' : 'REGISTER_PENDING',
    entityId: created.id,
    outcome: 'success',
    requestId,
  });

  return {
    pendingUserId: created.id,
    expiresAtMs,
    ...(env.exposeDemoOtp ? { demoOtp: otp } : {}),
  };
}

export const authService = {
  async ensureConfiguredAdmin({
    email = env.adminEmail,
    password = env.adminPassword,
    tenantId = env.adminTenantId,
  } = {}) {
    if (!email && !password) return false;
    if (!email || !password) {
      throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must both be configured to provision an administrator.');
    }

    const existing = await userRepository.findByEmail(email.trim().toLowerCase());
    if (existing) {
      if (existing.role !== ROLES.ADMIN) {
        throw new Error('ADMIN_EMAIL is already registered to a non-administrator account.');
      }
      return false;
    }

    const tenant = await userRepository.findTenantById(tenantId);
    if (!tenant) {
      throw new Error(`Configured administrator tenant "${tenantId}" does not exist or is inactive.`);
    }

    const cleanEmail = email.trim().toLowerCase();
    try {
      await userRepository.createUser({
        id: generateId('u'),
        publicId: `@admin_${sha256(cleanEmail).slice(0, 8)}`,
        name: 'Rituals Administrator',
        initials: 'RA',
        email: cleanEmail,
        passwordHash: await bcrypt.hash(password, env.bcryptRounds),
        role: ROLES.ADMIN,
        tenantId,
        status: USER_STATUS.ACTIVE,
        emailVerified: true,
      });
      return true;
    } catch (error) {
      if (error?.code === 11000) {
        const raced = await userRepository.findByEmail(cleanEmail);
        if (raced?.role === ROLES.ADMIN) return false;
      }
      throw error;
    }
  },

  async listTenants() {
    return userRepository.listActiveTenants();
  },

  async getAdminBootstrapStatus() {
    return {
      available: Boolean(env.adminBootstrapToken) && !(await userRepository.hasAdmin()),
    };
  },

  async bootstrapAdmin({ setupToken, ...userInput }) {
    if (!env.adminBootstrapToken) {
      throw forbidden('First administrator setup is not enabled.', 'ADMIN_BOOTSTRAP_DISABLED');
    }
    if (!timingSafeEqualStr(setupToken, env.adminBootstrapToken)) {
      throw unauthorized('Invalid administrator setup token.', 'INVALID_BOOTSTRAP_TOKEN');
    }
    if (await userRepository.hasAdmin()) {
      throw conflict('An administrator account already exists.', 'ADMIN_ALREADY_EXISTS');
    }

    return createPendingUser({
      ...userInput,
      role: ROLES.ADMIN,
      requestId: userInput.requestId,
      isBootstrapAdmin: true,
    });
  },

  async registerWithEmail(userInput) {
    return createPendingUser({ ...userInput, role: ROLES.CUSTOMER });
  },

  async registerWorkerWithEmail(userInput) {
    return createPendingUser({ ...userInput, role: ROLES.WORKER });
  },

  async requestLoginOtp({ email, password, requestId }) {
    const cleanEmail = email.trim().toLowerCase();
    const user = await userRepository.findByEmailWithPassword(cleanEmail);
    if (!user) {
      throw unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    const validPassword = await bcrypt.compare(password, user.passwordHash);
    if (!validPassword) {
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'LOGIN_FAILED',
        entityId: user.id,
        outcome: 'failed',
        requestId,
        reason: 'Invalid password',
      });
      throw unauthorized('Invalid email or password.', 'INVALID_CREDENTIALS');
    }

    if (user.status === USER_STATUS.SUSPENDED) {
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'OTP_REQUEST',
        entityId: user.id,
        outcome: 'denied',
        requestId,
        reason: 'Account suspended',
      });
      throw forbidden('Account suspended by administrator.', 'ACCOUNT_SUSPENDED');
    }

    if (user.role === ROLES.WORKER && user.status === USER_STATUS.PENDING && user.emailVerified) {
      throw forbidden(
        'Your email is verified. Wait for an administrator to approve your delivery worker account.',
        'WORKER_APPROVAL_PENDING'
      );
    }

    const { otp, expiresAtMs } = await createAndQueueOtp(user, 'login');
    return {
      userId: user.id,
      expiresAtMs,
      ...(env.exposeDemoOtp ? { demoOtp: otp } : {}),
    };
  },

  async resendOtp({ email, requestId }) {
    const cleanEmail = email.trim().toLowerCase();
    const user = await userRepository.findByEmail(cleanEmail);
    if (!user) {
      throw unauthorized('No account found with that email.', 'INVALID_CREDENTIALS');
    }
    if (user.status === USER_STATUS.SUSPENDED) {
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'OTP_RESEND',
        entityId: user.id,
        outcome: 'denied',
        requestId,
        reason: 'Account suspended',
      });
      throw forbidden('Account suspended by administrator.', 'ACCOUNT_SUSPENDED');
    }
    if (user.role === ROLES.WORKER && user.status === USER_STATUS.PENDING && user.emailVerified) {
      throw forbidden(
        'Your delivery worker account is awaiting administrator approval.',
        'WORKER_APPROVAL_PENDING'
      );
    }

    const { otp, expiresAtMs } = await createAndQueueOtp(
      user,
      user.emailVerified ? 'login' : 'register'
    );
    return {
      userId: user.id,
      expiresAtMs,
      ...(env.exposeDemoOtp ? { demoOtp: otp } : {}),
    };
  },

  async verifyEmailOtp({ userId, otp, requestId }) {
    const user = await userRepository.findById(userId);
    if (!user) {
      throw unauthorized('No active OTP challenge. Request a new OTP.', 'INVALID_OTP');
    }
    if (user.status === USER_STATUS.SUSPENDED) {
      throw forbidden('Account suspended by administrator.', 'ACCOUNT_SUSPENDED');
    }

    const challenge = await userRepository.findLatestOtpChallenge(userId);
    if (!challenge) {
      throw unauthorized('No active OTP challenge. Request a new OTP.', 'INVALID_OTP');
    }

    const nowMs = Date.now();
    if (challenge.used) {
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'EMAIL_OTP_REPLAY',
        entityId: user.id,
        outcome: 'failed',
        requestId,
        reason: 'Replayed OTP rejected',
      });
      throw unauthorized('OTP already used. Request a fresh code.', 'OTP_REPLAYED');
    }

    if (nowMs > challenge.expiresAtMs) {
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'EMAIL_OTP_EXPIRED',
        entityId: user.id,
        outcome: 'failed',
        requestId,
        reason: 'OTP expired',
      });
      throw unauthorized('OTP expired. Request resend.', 'OTP_EXPIRED');
    }

    if (challenge.attempts >= 5) {
      throw unauthorized('Too many invalid OTP attempts. Request a new OTP.', 'OTP_ATTEMPTS_EXCEEDED');
    }

    const consumed = await userRepository.consumeOtpAtomically(
      challenge.id,
      sha256(otp.trim()),
      nowMs
    );

    if (!consumed) {
      await userRepository.incrementOtpAttempts(challenge.id);
      await recordAudit({
        tenantId: user.tenantId,
        actorId: user.id,
        actorPublicId: user.publicId,
        role: user.role,
        action: 'EMAIL_OTP_INVALID',
        entityId: user.id,
        outcome: 'failed',
        requestId,
        reason: 'Incorrect OTP',
      });
      throw unauthorized('Incorrect 6-digit OTP.', 'INVALID_OTP');
    }

    const wasUnverified = !user.emailVerified;
    const verifiedUser =
      user.role === ROLES.WORKER && user.status === USER_STATUS.PENDING
        ? await userRepository.verifyWorkerEmailPending(user.id)
        : await userRepository.activateVerifiedUser(user.id);
    if (!verifiedUser) {
      throw forbidden('Account is suspended.', 'ACCOUNT_SUSPENDED');
    }

    const tenant = await userRepository.findTenantById(verifiedUser.tenantId);
    const pendingWorkerApproval =
      verifiedUser.role === ROLES.WORKER && verifiedUser.status === USER_STATUS.PENDING;
    const tokens = pendingWorkerApproval ? null : await issueTokensForUser(verifiedUser);

    await recordAudit({
      tenantId: verifiedUser.tenantId,
      actorId: verifiedUser.id,
      actorPublicId: verifiedUser.publicId,
      role: verifiedUser.role,
      action: 'EMAIL_OTP_VERIFIED',
      entityId: verifiedUser.id,
      outcome: 'success',
      requestId,
    });

    if (wasUnverified) {
      await recordAnalytics({
        tenantId: verifiedUser.tenantId,
        event: 'signup_verified',
        userId: verifiedUser.id,
      });
    }

    if (pendingWorkerApproval) {
      return {
        pendingApproval: true,
        user: toUserDto(verifiedUser),
        tenant,
      };
    }

    return {
      ...tokens,
      user: toUserDto(verifiedUser),
      tenant,
    };
  },

  async refreshSession({ refreshToken }) {
    let payload;
    try {
      payload = jwt.verify(refreshToken, env.jwtRefreshSecret);
    } catch {
      throw unauthorized('Invalid or expired refresh token.', 'INVALID_REFRESH_TOKEN');
    }

    const existing = await userRepository.findRefreshSessionByJti(payload.jti);
    if (!existing) {
      throw unauthorized('Refresh session not found.', 'INVALID_REFRESH_TOKEN');
    }

    if (existing.revoked) {
      // Reuse detection: revoke all sessions for this user
      await userRepository.revokeAllUserRefreshSessions(existing.userId);
      throw unauthorized('Refresh session already revoked.', 'SESSION_REVOKED');
    }
    if (existing.expiresAtMs <= Date.now()) {
      await userRepository.revokeRefreshSession(existing.jti);
      throw unauthorized('Refresh token has expired.', 'INVALID_REFRESH_TOKEN');
    }

    const user = await userRepository.findById(existing.userId);
    if (!user || user.status !== USER_STATUS.ACTIVE || !user.emailVerified) {
      throw forbidden('Account is not active.', 'ACCOUNT_SUSPENDED');
    }

    const newJti = generateId('ses');
    const rotated = await userRepository.rotateRefreshSessionAtomically(
      existing.jti,
      sha256(refreshToken),
      newJti,
      Date.now()
    );

    if (!rotated) {
      throw unauthorized('Refresh token expired or invalid.', 'INVALID_REFRESH_TOKEN');
    }

    const accessToken = jwt.sign(
      { sub: user.id, role: user.role, tenantId: user.tenantId, jti: newJti },
      env.jwtAccessSecret,
      { expiresIn: env.jwtAccessTtl }
    );
    const decoded = jwt.decode(accessToken);
    const jwtExpiresAtMs = decoded?.exp ? decoded.exp * 1000 : Date.now() + 15 * 60 * 1000;

    const newRefreshToken = jwt.sign(
      { sub: user.id, jti: newJti, tenantId: user.tenantId },
      env.jwtRefreshSecret,
      { expiresIn: `${env.jwtRefreshTtlDays}d` }
    );

    await userRepository.createRefreshSession({
      jti: newJti,
      userId: user.id,
      tenantId: user.tenantId,
      tokenHash: sha256(newRefreshToken),
      revoked: false,
      expiresAtMs: Date.now() + env.jwtRefreshTtlDays * 24 * 60 * 60 * 1000,
      createdAtMs: Date.now(),
    });

    return { accessToken, refreshToken: newRefreshToken, jwtExpiresAtMs };
  },

  async logout({ user, jti, refreshToken, requestId }) {
    if (jti) {
      await userRepository.revokeRefreshSession(jti);
    }
    if (refreshToken) {
      try {
        const payload = jwt.verify(refreshToken, env.jwtRefreshSecret);
        if (payload?.jti) {
          await userRepository.revokeRefreshSession(payload.jti);
        }
      } catch {
        // Ignore malformed token during logout
      }
    }
    await recordAudit({
      tenantId: user.tenantId,
      actorId: user.id,
      actorPublicId: user.publicId,
      role: user.role,
      action: 'SESSION_REVOKED',
      entityId: user.id,
      outcome: 'success',
      requestId,
    });
  },

  async getMe(user) {
    const tenant = await userRepository.findTenantById(user.tenantId);
    return { user: toUserDto(user), tenant };
  },

  async switchTenant({ currentUser, targetTenantId, requestId }) {
    const tenant = await userRepository.findTenantById(targetTenantId);
    if (!tenant) {
      throw badRequest('Invalid campus tenant.', 'INVALID_TENANT');
    }

    const targetMembership = await userRepository.findActiveCustomerInTenantByEmail(
      targetTenantId,
      currentUser.email
    );
    if (!targetMembership) {
      await recordAudit({
        tenantId: currentUser.tenantId,
        actorId: currentUser.id,
        actorPublicId: currentUser.publicId,
        role: currentUser.role,
        action: 'TENANT_SWITCH_DENIED',
        entityId: targetTenantId,
        outcome: 'denied',
        requestId,
        reason: 'No active membership in target tenant',
      });
      throw forbidden('No active membership in selected campus tenant.', 'NO_TENANT_MEMBERSHIP');
    }

    const tokens = await issueTokensForUser(targetMembership);
    return {
      ...tokens,
      user: toUserDto(targetMembership),
      tenant,
    };
  },
};
