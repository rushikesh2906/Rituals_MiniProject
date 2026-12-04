import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { MAX_UPLOAD_BYTES } from '../constants/index.js';
import { badRequest } from '../utils/errors.js';

const ALLOWED_MIMES = new Map([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
]);

function hasValidImageMagicBytes(filePath, mimeType) {
  const fd = fs.openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(12);
    const bytesRead = fs.readSync(fd, buf, 0, 12, 0);
    if (bytesRead < 4) return false;
    if (mimeType === 'image/jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (mimeType === 'image/png') {
      return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    }
    if (mimeType === 'image/webp') {
      return (
        bytesRead >= 12 &&
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    return false;
  } finally {
    fs.closeSync(fd);
  }
}

const storage = multer.diskStorage({
  destination: (req, _file, cb) => {
    const tenantId = req.auth?.tenantId || 'shared';
    const dest = path.join(env.uploadDir, 'tenants', tenantId);
    fs.mkdirSync(dest, { recursive: true });
    cb(null, dest);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIMES.get(file.mimetype) || '.bin';
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

export const uploadImageMiddleware = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIMES.has(file.mimetype)) {
      return cb(badRequest('Only JPEG, PNG, and WebP images are allowed.', 'INVALID_IMAGE_TYPE'));
    }
    return cb(null, true);
  },
});

export function verifyUploadedImageMagicBytes(req, _res, next) {
  if (!req.file) {
    return next(badRequest('Image file is required.', 'IMAGE_REQUIRED'));
  }
  try {
    const valid = hasValidImageMagicBytes(req.file.path, req.file.mimetype);
    if (!valid) {
      fs.rmSync(req.file.path, { force: true });
      return next(badRequest('Uploaded file failed image signature check.', 'INVALID_IMAGE_CONTENT'));
    }
    return next();
  } catch (err) {
    fs.rmSync(req.file.path, { force: true });
    return next(err);
  }
}
