# Rituals — Input Validation Rules

Validation is enforced via Zod schemas in `src/validators/` using `validate(schema)` middleware before controllers execute.

## Common Rules
- Strip/reject unknown keys where appropriate; coerce/trim strings explicitly.
- **Email**: valid email format, trimmed, lowercased, max 254 chars.
- **Public ID**: trimmed, lowercased, auto-prefixed with `@` if omitted, matches `/^@[a-z0-9_]{2,24}$/`.
- **Password**: min 6 chars, max 128 chars.
- **OTP (Email)**: 6 digits (`/^\d{6}$/`).
- **Delivery OTP**: 4 digits (`/^\d{4}$/`).
- **Money (`pricePaise`, `deliveryFeePaise`, `extraChargePaise`, `amountPaise`)**: finite integer `>= 0` (`> 0` for product prices).
- **Quantities (`qty`)**: finite integer `>= 1` and `<= 50` per line item.
- **Meeting Point**: non-empty trimmed string, 3–140 chars (no geolocation coordinates required).
- **Group Deadline (`deadlineMins`)**: integer `1..1440` (must yield a future `deadlineUtcMs > nowMs`).
- **Idempotency Key**: non-empty string, 6–128 chars.
- **Image Uploads**: Multer validates size `<= 2MB`, MIME `image/jpeg | image/png | image/webp`, and magic bytes before storing bytes in MongoDB GridFS.
