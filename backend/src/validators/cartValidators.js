import { z } from 'zod';

const cartItemSchema = z.object({
  productId: z.string().trim().min(1).max(128),
  name: z.string().trim().min(1).max(120),
  unitPricePaise: z.number().int().min(1),
  qty: z.number().int().min(1).max(50),
});

export const saveCartSchema = z.object({
  restaurantId: z.string().trim().max(128).default(''),
  mode: z.enum(['individual', 'group']).default('individual'),
  groupId: z.string().trim().max(128).optional(),
  meetingPoint: z.string().trim().max(140).default(''),
  items: z.array(cartItemSchema).max(50).default([]),
  lastValidatedPriceSnapshot: z.record(z.string(), z.number().int().min(0)).default({}),
});
