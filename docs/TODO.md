# Rituals — Backend Implementation TODO

- [x] Inspect PRD, Architecture diagram, and existing React frontend
- [x] Create `/docs` AI context system (14 files)
- [x] Scaffold `/backend` structure, `package.json`, `.env.example`, `.gitignore`
- [x] Core config (`env`, `database`, `logger`), error handling, security middlewares, `app.js`, `server.js`
- [x] Models & Tenant-scoped Repositories
- [x] Auth, Email OTP (Nodemailer/outbox), JWT + Rotating Refresh, Tenant switch
- [x] Profiles (`@publicId` lookup) & Follow graph
- [x] Restaurants, Products, Multer image upload, Cart validation
- [x] Group ordering, Follower-only invites, Socket.IO, Deadline worker, Integer-paise split
- [x] Orders, Idempotent checkout, Fulfillment state machine, Host-only Delivery OTP, Cash ledger
- [x] Admin console APIs, Support issues, Audit trail, Seed script
- [x] Automated unit & integration tests passing
- [ ] Update `API_CONTRACT.md`, `CHANGELOG.md`, `README.md`, and mark completed items
