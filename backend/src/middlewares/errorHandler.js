import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { AppError } from '../utils/errors.js';

export function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`,
    code: 'NOT_FOUND',
    requestId: req.requestId,
    errors: [],
  });
}

export function errorHandler(err, req, res, _next) {
  let statusCode = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'An unexpected error occurred.';
  let errors = [];

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    errors = err.errors ?? [];
  } else if (err?.code === 11000) {
    statusCode = 409;
    code = 'CONFLICT';
    const fields = Object.keys(err.keyPattern || err.keyValue || {});
    message = fields.length > 0 ? `Duplicate value for ${fields.join(', ')}.` : 'Duplicate record.';
  } else if (err?.name === 'ValidationError') {
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = 'Validation failed.';
    errors = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  } else if (err?.name === 'CastError') {
    statusCode = 400;
    code = 'BAD_REQUEST';
    message = `Invalid identifier for ${err.path}.`;
  } else if (err?.name === 'MulterError') {
    statusCode = 400;
    code = 'UPLOAD_ERROR';
    message = err.code === 'LIMIT_FILE_SIZE' ? 'Image file exceeds 2MB size limit.' : err.message;
  }

  if (statusCode >= 500) {
    logger.error('Unhandled request error', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      tenantId: req.auth?.tenantId,
      userId: req.auth?.userId,
      errorMessage: err?.message,
      stack: env.isProd ? undefined : err?.stack,
    });
  } else if (statusCode >= 400) {
    logger.warn('Request rejected', {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode,
      code,
      tenantId: req.auth?.tenantId,
      userId: req.auth?.userId,
    });
  }

  res.status(statusCode).json({
    success: false,
    message: env.isProd && statusCode >= 500 ? 'Internal server error.' : message,
    code,
    requestId: req.requestId,
    errors,
  });
}
