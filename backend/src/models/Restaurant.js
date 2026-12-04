import mongoose from 'mongoose';

const restaurantSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    tenantId: { type: String, required: true, index: true },
    name: { type: String, required: true, trim: true },
    cuisineSummary: { type: String, required: true, trim: true },
    etaLabel: { type: String, required: true, trim: true },
    deliveryFeePaise: { type: Number, required: true, min: 0 },
    imageUrl: { type: String, required: true, trim: true },
    categories: {
      type: [String],
      enum: ['snacks', 'meals'],
      default: ['snacks'],
    },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false }
);

restaurantSchema.index({ tenantId: 1, active: 1 });

export const RestaurantModel = mongoose.model('Restaurant', restaurantSchema);
