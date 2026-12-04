import mongoose from 'mongoose';
import { ROLES, USER_STATUS } from '../constants/index.js';

const userSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, trim: true },
    publicId: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    initials: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, required: true, enum: Object.values(ROLES) },
    tenantId: { type: String, required: true, index: true },
    status: {
      type: String,
      required: true,
      enum: Object.values(USER_STATUS),
      default: USER_STATUS.PENDING,
    },
    emailVerified: { type: Boolean, default: false },
    restaurantId: { type: String, required: false },
    isBootstrapAdmin: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false }
);

userSchema.index({ tenantId: 1, publicId: 1 }, { unique: true });
userSchema.index({ tenantId: 1, role: 1, status: 1 });
userSchema.index(
  { isBootstrapAdmin: 1 },
  { unique: true, partialFilterExpression: { isBootstrapAdmin: true } }
);

export const UserModel = mongoose.model('User', userSchema);
