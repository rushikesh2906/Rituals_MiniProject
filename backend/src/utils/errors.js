export class AppError extends Error {
  constructor(statusCode, code, message, errors = []) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.errors = errors;
    this.isOperational = true;
  }
}

export const badRequest = (message, code = 'BAD_REQUEST', errors = []) =>
  new AppError(400, code, message, errors);

export const unauthorized = (message = 'Authentication required.', code = 'UNAUTHORIZED') =>
  new AppError(401, code, message);

export const forbidden = (message = 'You do not have permission for this action.', code = 'FORBIDDEN') =>
  new AppError(403, code, message);

export const notFound = (message = 'Resource not found.', code = 'NOT_FOUND') =>
  new AppError(404, code, message);

export const conflict = (message, code = 'CONFLICT', errors = []) =>
  new AppError(409, code, message, errors);

export const locked = (message, code = 'OTP_LOCKED') =>
  new AppError(423, code, message);
