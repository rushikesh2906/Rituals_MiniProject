# Rituals — Error Handling Standard

## Response Envelope
All API errors pass through the centralized Express error handler (`src/middlewares/errorHandler.js`) and return:

```json
{
  "success": false,
  "message": "Human-readable error description",
  "code": "MACHINE_READABLE_CODE",
  "requestId": "req_a1b2c3",
  "errors": []
}
```

## Standard Error Codes & HTTP Statuses
| HTTP | Code | Meaning |
|---|---|---|
| 400 | `BAD_REQUEST` / `VALIDATION_ERROR` | Malformed input, failed Zod schema, or invalid business parameter |
| 401 | `UNAUTHORIZED` / `TOKEN_EXPIRED` / `INVALID_OTP` | Missing/expired JWT, bad credentials, or invalid/replayed OTP |
| 403 | `FORBIDDEN` / `ACCOUNT_SUSPENDED` / `TENANT_MISMATCH` | Authenticated user lacks role, ownership, assignment, or active membership |
| 404 | `NOT_FOUND` | Missing entity or cross-tenant record hidden |
| 409 | `CONFLICT` / `PRICE_CHANGED` / `DEADLINE_PASSED` / `INVALID_STATE_TRANSITION` | Duplicate unique field, catalog mismatch at checkout, expired group deadline, or invalid state machine step |
| 423 | `OTP_LOCKED` | Delivery OTP locked after 3 invalid attempts |
| 429 | `RATE_LIMITED` | Too many requests (auth/OTP throttling) |
| 500 | `INTERNAL_ERROR` | Unexpected server error (stack trace suppressed in production) |

## Rules
- Controllers never manually format ad-hoc error payloads; they throw `AppError` (or forward `next(err)`).
- Mongoose duplicate key errors (`11000`) and validation/cast errors are normalized into `409` / `400` in `errorHandler.js`.
- Every 5xx or failed critical operation logs `requestId`, `tenantId`, `userId`, and `code` without secrets or OTPs.
