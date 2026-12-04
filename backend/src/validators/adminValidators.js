import { z } from 'zod';

export const updateUserStatusSchema = z.object({
  status: z.enum(['active', 'suspended']).optional(),
});

export const toggleRestaurantSchema = z.object({
  active: z.boolean().optional(),
});

export const setExtraChargeSchema = z.object({
  extraChargePaise: z.number().int().min(0).max(1_000_000),
});

export const updateAdSchema = z
  .object({
    kicker: z.string().trim().min(1).max(100).optional(),
    headline: z.string().trim().min(1).max(120).optional(),
    body: z.string().trim().min(1).max(400).optional(),
    ctaLabel: z.string().trim().min(1).max(50).optional(),
    imageUrl: z.string().trim().max(500).optional(),
    active: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'At least one field is required');

export const createIssueSchema = z.object({
  orderCode: z.string().trim().min(2).max(40),
  description: z.string().trim().min(3).max(500),
});
