import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function toInt(value, fallback) {
  const parsed = Number.parseInt(value ?? '', 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toBool(value, fallback = false) {
  if (value === undefined) return fallback;
  return value === 'true' || value === '1';
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProd = nodeEnv === 'production';
const adminBootstrapToken = process.env.ADMIN_BOOTSTRAP_TOKEN?.trim() || '';

if (isProd) {
  const required = ['MONGODB_URI', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'OTP_ENCRYPTION_KEY'];
  for (const key of required) {
    if (!process.env[key]) {
      throw new Error(`Missing required production environment variable: ${key}`);
    }
  }
}

if (adminBootstrapToken && adminBootstrapToken.length < 32) {
  throw new Error('ADMIN_BOOTSTRAP_TOKEN must contain at least 32 characters when configured.');
}

export const env = {
  nodeEnv,
  isProd,
  isTest: nodeEnv === 'test',
  port: toInt(process.env.PORT, 4000),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/rituals_dev',
  mongodbTransactions: toBool(process.env.MONGODB_TRANSACTIONS, false),
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'dev-only-access-secret-change-in-prod-32c',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-only-refresh-secret-change-in-prod-32c',
  adminBootstrapToken,
  jwtAccessTtl: process.env.JWT_ACCESS_TTL || '15m',
  jwtRefreshTtlDays: toInt(process.env.JWT_REFRESH_TTL_DAYS, 7),
  otpEncryptionKey:
    process.env.OTP_ENCRYPTION_KEY ||
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: toInt(process.env.SMTP_PORT, 587),
    secure: toBool(process.env.SMTP_SECURE, false),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'Rituals Campus <no-reply@rituals.local>',
  },
  exposeDemoOtp: !isProd && toBool(process.env.EXPOSE_DEMO_OTP, true),
  uploadDir: path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || 'uploads'),
  bcryptRounds: toInt(process.env.BCRYPT_ROUNDS, nodeEnv === 'test' ? 4 : 12),
  deadlineWorkerIntervalMs: toInt(process.env.DEADLINE_WORKER_INTERVAL_MS, 5000),
  outboxWorkerIntervalMs: toInt(process.env.OUTBOX_WORKER_INTERVAL_MS, 2000),
};
