import { OtpChallengeModel } from '../models/OtpChallenge.js';
import { RefreshSessionModel } from '../models/RefreshSession.js';
import { TenantModel } from '../models/Tenant.js';
import { UserModel } from '../models/User.js';

export const userRepository = {
  findTenantById(tenantId) {
    return TenantModel.findOne({ id: tenantId, active: true }).lean();
  },

  listActiveTenants() {
    return TenantModel.find({ active: true }).sort({ name: 1 }).lean();
  },

  hasAdmin() {
    return UserModel.exists({ role: 'admin' });
  },

  findByEmailWithPassword(email) {
    return UserModel.findOne({ email: email.toLowerCase() }).select('+passwordHash').lean();
  },

  findByEmail(email) {
    return UserModel.findOne({ email: email.toLowerCase() }).lean();
  },

  findById(userId) {
    return UserModel.findOne({ id: userId }).lean();
  },

  findByIdInTenant(tenantId, userId) {
    return UserModel.findOne({ id: userId, tenantId }).lean();
  },

  findByPublicIdInTenant(tenantId, publicId) {
    return UserModel.findOne({ tenantId, publicId: publicId.toLowerCase() }).lean();
  },

  findActiveCustomerByPublicIdInTenant(tenantId, publicId) {
    return UserModel.findOne({
      tenantId,
      publicId: publicId.toLowerCase(),
      role: 'customer',
      status: 'active',
      emailVerified: true,
    }).lean();
  },

  findActiveCustomerInTenantByEmail(tenantId, email) {
    return UserModel.findOne({
      tenantId,
      email: email.toLowerCase(),
      status: 'active',
      emailVerified: true,
    }).lean();
  },

  listByTenant(tenantId) {
    return UserModel.find({ tenantId }).sort({ createdAt: -1 }).lean();
  },

  findActiveWorkerInTenant(tenantId) {
    return UserModel.findOne({
      tenantId,
      role: 'worker',
      status: 'active',
      emailVerified: true,
    }).lean();
  },

  createUser(doc) {
    return UserModel.create(doc);
  },

  activateVerifiedUser(userId) {
    return UserModel.collection
      .findOneAndUpdate(
        { id: userId, status: { $ne: 'suspended' } },
        { $set: { status: 'active', emailVerified: true } },
        { returnDocument: 'after' }
      )
      .then((result) => result?.value ?? (result && !Object.prototype.hasOwnProperty.call(result, 'value') ? result : null));
  },

  verifyWorkerEmailPending(userId) {
    return UserModel.findOneAndUpdate(
      { id: userId, role: 'worker', status: 'pending' },
      { $set: { emailVerified: true } },
      { new: true }
    ).lean();
  },

  updateStatusInTenant(tenantId, userId, status) {
    return UserModel.findOneAndUpdate(
      { id: userId, tenantId },
      { $set: { status } },
      { new: true }
    ).lean();
  },

  invalidatePreviousOtps(userId) {
    return OtpChallengeModel.updateMany({ userId, used: false }, { $set: { used: true } });
  },

  createOtpChallenge(doc) {
    return OtpChallengeModel.create(doc);
  },

  findLatestOtpChallenge(userId) {
    return OtpChallengeModel.findOne({ userId }).sort({ createdAtMs: -1 }).lean();
  },

  consumeOtpAtomically(challengeId, codeHash, nowMs) {
    return OtpChallengeModel.findOneAndUpdate(
      { id: challengeId, used: false, codeHash },
      { $set: { used: true } },
      { new: true }
    ).lean();
  },

  incrementOtpAttempts(challengeId) {
    return OtpChallengeModel.findOneAndUpdate(
      { id: challengeId, used: false },
      { $inc: { attempts: 1 } },
      { new: true }
    ).lean();
  },

  createRefreshSession(doc) {
    return RefreshSessionModel.create(doc);
  },

  findRefreshSessionByJti(jti) {
    return RefreshSessionModel.findOne({ jti }).lean();
  },

  rotateRefreshSessionAtomically(jti, tokenHash, replacedByJti, nowMs) {
    return RefreshSessionModel.findOneAndUpdate(
      { jti, tokenHash, revoked: false },
      { $set: { revoked: true, replacedByJti } },
      { new: true }
    ).lean();
  },

  revokeRefreshSession(jti) {
    return RefreshSessionModel.updateOne({ jti }, { $set: { revoked: true } });
  },

  revokeAllUserRefreshSessions(userId) {
    return RefreshSessionModel.updateMany({ userId, revoked: false }, { $set: { revoked: true } });
  },
};
