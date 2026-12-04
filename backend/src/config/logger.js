import { env } from './env.js';

const REDACTED_KEYS = new Set([
  'password',
  'passwordHash',
  'otp',
  'deliveryOtp',
  'deliveryOtpHash',
  'deliveryOtpEnc',
  'token',
  'accessToken',
  'refreshToken',
  'authorization',
  'secret',
]);

function sanitize(value) {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(sanitize);
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (REDACTED_KEYS.has(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = sanitize(v);
      }
    }
    return out;
  }
  return value;
}

function emit(level, message, meta = {}) {
  if (env.isTest && level === 'info') return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    message,
    ...sanitize(meta),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  info: (msg, meta) => emit('info', msg, meta),
  warn: (msg, meta) => emit('warn', msg, meta),
  error: (msg, meta) => emit('error', msg, meta),
};
