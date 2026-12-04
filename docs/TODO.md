# Rituals — Backend Implementation TODO

- [x] Inspect PRD, Architecture diagram, and existing React frontend
- [x] Create `/docs` AI context system (14 files)
- [ ] Scaffold `/backend` structure, `package.json`, `.env.example`, `.gitignore`
- [ ] Core config (`env`, `database`, `logger`), error handling, security middlewares, `app.js`, `server.js`
- [ ] Models & Tenant-scoped Repositories
- [ ] Auth, Email OTP (Nodemailer/outbox), JWT + Rotating Refresh, Tenant switch
- [ ] Profiles (`@publicId` lookup) & Follow graph
- [ ] Restaurants, Products, Multer image upload, Cart validation
- [ ] Group ordering, Follower-only invites, Socket.IO, Deadline worker, Integer-paise split
- [ ] Orders, Idempotent checkout, Fulfillment state machine, Host-only Delivery OTP, Cash ledger
- [ ] Admin console APIs, Support issues, Audit trail, Seed script
- [ ] Automated unit & integration tests passing
- [ ] Update `API_CONTRACT.md`, `CHANGELOG.md`, `README.md`, and mark completed items
