import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    restaurantId: { type: String, required: true, index: true },
    tenantId: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    pricePaise: { type: Number, required: true, min: 1 },
    imageUrl: { type: String, required: false, trim: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false }
);

productSchema.index({ tenantId: 1, restaurantId: 1, active: 1 });

export const ProductModel = mongoose.model('Product', productSchema);
