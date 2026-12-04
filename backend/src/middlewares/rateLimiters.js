import rateLimit from 'express-rate-limit';
import { env } from '../config/env.js';

function createHandler(message) {
  return (req, res) => {
    res.status(429).json({
      success: false,
      message,
      code: 'RATE_LIMITED',
      requestId: req.requestId,
      errors: [],
    });
  };
}

export const globalRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: env.isTest ? 2000 : 120,
  standardHeaders: true,
  legacyHeaders: false,
  handler: createHandler('Too many requests. Please slow down.'),
});

export const authOtpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.isTest ? 500 : 15,
  standardHeaders: true,
  legacyHeaders: false,
  handler: createHandler('Too many authentication or OTP attempts. Try again later.'),
});
