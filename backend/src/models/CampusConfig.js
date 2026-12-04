import mongoose from 'mongoose';

const campusConfigSchema = new mongoose.Schema(
  {
    tenantId: { type: String, required: true, unique: true },
    extraChargePaise: { type: Number, default: 0, min: 0 },
    orderSeq: { type: Number, default: 1046, min: 1 },
  },
  { versionKey: false }
);

export const CampusConfigModel = mongoose.model('CampusConfig', campusConfigSchema);
