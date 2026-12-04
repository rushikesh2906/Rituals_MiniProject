import { badRequest } from '../utils/errors.js';

export function validate(schema, source = 'body') {
  return (req, _res, next) => {
    const result = schema.safeParse(req[source]);
    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      return next(badRequest('Validation failed.', 'VALIDATION_ERROR', errors));
    }
    req[source] = result.data;
    return next();
  };
}
