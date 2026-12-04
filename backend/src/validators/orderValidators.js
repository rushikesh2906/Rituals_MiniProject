import { z } from 'zod';

const cartLineSchema = z.object({
  productId: z.string().trim().min(1).max(128),
  qty: z.number().int().min(1).max(50),
  unitPricePaise: z.number().int().min(1).optional(),
  expectedPricePaise: z.number().int().min(1).optional(),
  name: z.string().trim().max(120).optional(),
});

export const createProductSchema = z.object({
  restaurantId: z.string().trim().min(1).max(128).optional(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(300).optional(),
  pricePaise: z.number().int().min(1).max(10_000_000),
  imageUrl: z.string().trim().max(500).optional(),
});

export const updateProductSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(300).optional(),
    pricePaise: z.number().int().min(1).max(10_000_000).optional(),
    active: z.boolean().optional(),
    imageUrl: z.string().trim().max(500).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'At least one field is required');

export const validateCartSchema = z.object({
  restaurantId: z.string().trim().min(1).max(128),
  items: z.array(cartLineSchema).min(1).max(50),
});

export const individualCheckoutSchema = z.object({
  restaurantId: z.string().trim().min(1).max(128),
  meetingPoint: z.string().trim().min(3).max(140),
  items: z.array(cartLineSchema).min(1).max(50),
  idempotencyKey: z.string().trim().min(4).max(128),
});

export const createGroupSchema = z.object({
  restaurantId: z.string().trim().min(1).max(128),
  meetingPoint: z.string().trim().min(3).max(140),
  deadlineMins: z.number().int().min(1).max(1440),
  initialItems: z.array(cartLineSchema).max(50).optional(),
});

export const joinGroupSchema = z.object({
  items: z.array(cartLineSchema).min(1).max(50),
});

export const resolveGroupSchema = z.object({
  action: z.enum(['convert_solo', 'cancel']),
});

export const verifyDeliveryOtpSchema = z.object({
  otp: z.string().trim().regex(/^\d{4}$/, 'Delivery OTP must be 4 digits'),
});

export const recordCashSchema = z.object({
  status: z.enum(['recorded', 'disputed']),
  amountPaise: z.number().int().min(0).max(100_000_000),
});
