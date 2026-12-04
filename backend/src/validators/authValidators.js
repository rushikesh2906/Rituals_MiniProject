import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  publicId: z
    .string()
    .trim()
    .regex(/^@?[a-zA-Z0-9_]{2,24}$/, 'Public ID must be 2-24 alphanumeric/underscore characters'),
  password: z.string().min(6).max(128),
  tenantId: z.string().trim().min(2).max(64),
});

export const registerWorkerSchema = registerSchema;

export const bootstrapAdminSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  publicId: z
    .string()
    .trim()
    .regex(/^@?[a-zA-Z0-9_]{2,24}$/, 'Public ID must be 2-24 alphanumeric/underscore characters'),
  password: z.string().min(6).max(128),
  tenantId: z.string().trim().min(2).max(64),
  setupToken: z.string().min(32).max(512),
});

export const loginOtpSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export const resendOtpSchema = z.object({
  email: z.string().trim().email().max(254),
});

export const verifyOtpSchema = z.object({
  userId: z.string().trim().min(1).max(128),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be a 6-digit code'),
});

export const refreshSchema = z.object({
  refreshToken: z.string().trim().min(10),
});

export const logoutSchema = z.object({
  refreshToken: z.string().trim().optional(),
});

export const switchTenantSchema = z.object({
  tenantId: z.string().trim().min(2).max(64),
});

export const followSchema = z.object({
  targetUserId: z.string().trim().min(1).max(128),
});

export const lookupQuerySchema = z.object({
  publicId: z.string().trim().min(1).max(40),
});
