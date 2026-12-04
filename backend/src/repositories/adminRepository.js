import { AnalyticsEventModel } from '../models/AnalyticsEvent.js';
import { AuditEventModel } from '../models/AuditEvent.js';
import { CampusAdModel } from '../models/CampusAd.js';
import { CampusConfigModel } from '../models/CampusConfig.js';
import { SupportIssueModel } from '../models/SupportIssue.js';

export const adminRepository = {
  async getCampusConfig(tenantId) {
    const existing = await CampusConfigModel.findOne({ tenantId }).lean();
    if (existing) return existing;
    return CampusConfigModel.findOneAndUpdate(
      { tenantId },
      { $setOnInsert: { tenantId, extraChargePaise: 0, orderSeq: 1046 } },
      { upsert: true, new: true }
    ).lean();
  },

  setExtraChargePaise(tenantId, extraChargePaise) {
    return CampusConfigModel.findOneAndUpdate(
      { tenantId },
      { $set: { extraChargePaise }, $setOnInsert: { orderSeq: 1046 } },
      { upsert: true, new: true }
    ).lean();
  },

  listAdsInTenant(tenantId) {
    return CampusAdModel.find({ tenantId }).sort({ createdAt: -1 }).lean();
  },

  findActiveAdInTenant(tenantId) {
    return CampusAdModel.findOne({ tenantId, active: true }).lean();
  },

  updateAdInTenant(tenantId, adId, updates) {
    return CampusAdModel.findOneAndUpdate(
      { id: adId, tenantId },
      { $set: updates },
      { new: true }
    ).lean();
  },

  createIssue(doc) {
    return SupportIssueModel.create(doc);
  },

  listIssuesInTenant(tenantId) {
    return SupportIssueModel.find({ tenantId }).sort({ createdAtMs: -1 }).lean();
  },

  resolveIssueInTenant(tenantId, issueId) {
    return SupportIssueModel.findOneAndUpdate(
      { id: issueId, tenantId },
      { $set: { status: 'resolved' } },
      { new: true }
    ).lean();
  },

  appendAudit(doc) {
    return AuditEventModel.create(doc);
  },

  listAuditInTenant(tenantId, limit = 100) {
    return AuditEventModel.find({ tenantId })
      .sort({ timestampMs: -1 })
      .limit(limit)
      .lean();
  },

  recordAnalytics(doc) {
    return AnalyticsEventModel.create(doc);
  },
};
