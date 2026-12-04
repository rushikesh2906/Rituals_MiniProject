import multer from 'multer';
import { MAX_UPLOAD_BYTES } from '../constants/index.js';
import { badRequest } from '../utils/errors.js';

const ALLOWED_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function hasValidImageMagicBytes(buffer, mimeType) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export const uploadImageMiddleware = multer({
  storage: multer.memoryStorage(),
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
  if (!hasValidImageMagicBytes(req.file.buffer, req.file.mimetype)) {
    return next(badRequest('Uploaded file failed image signature check.', 'INVALID_IMAGE_CONTENT'));
  }
  return next();
}
