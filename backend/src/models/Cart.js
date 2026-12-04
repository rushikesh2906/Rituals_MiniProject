import mongoose from 'mongoose';

const cartItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true },
    name: { type: String, required: true },
    unitPricePaise: { type: Number, required: true, min: 1 },
    qty: { type: Number, required: true, min: 1, max: 50 },
  },
  { _id: false }
);

const cartSchema = new mongoose.Schema(
  {
    tenantId: { type: String, required: true },
    userId: { type: String, required: true },
    restaurantId: { type: String, default: '' },
    mode: { type: String, enum: ['individual', 'group'], default: 'individual' },
    groupId: { type: String, required: false },
    meetingPoint: { type: String, default: '' },
    items: { type: [cartItemSchema], default: [] },
    lastValidatedPriceSnapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true, versionKey: false }
);

cartSchema.index({ tenantId: 1, userId: 1 }, { unique: true });

export const CartModel = mongoose.model('Cart', cartSchema);
