import mongoose from 'mongoose';

const campusAdSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true, index: true },
    kicker: { type: String, required: true, trim: true },
    headline: { type: String, required: true, trim: true },
    body: { type: String, required: true, trim: true },
    ctaLabel: { type: String, required: true, trim: true },
    imageUrl: { type: String, required: false, trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false }
);

campusAdSchema.index({ tenantId: 1, active: 1 });

export const CampusAdModel = mongoose.model('CampusAd', campusAdSchema);
