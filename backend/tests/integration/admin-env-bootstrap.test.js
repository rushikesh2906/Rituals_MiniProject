import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import request from 'supertest';
import { setupTestDb, teardownTestDb } from '../fixtures/testApp.js';

let app;
let authService;

before(async () => {
  app = await setupTestDb();
  ({ authService } = await import('../../src/services/authService.js'));
});

after(async () => {
  await teardownTestDb();
});

test('Configured first administrator is provisioned once and can sign in with OTP', async () => {
  const credentials = {
    email: 'admin@gmail.com',
    password: 'admin@123',
    tenantId: 'north-campus',
  };

  assert.equal(await authService.ensureConfiguredAdmin(credentials), true);
  assert.equal(
    await authService.ensureConfiguredAdmin({ ...credentials, password: 'different-password' }),
    false
  );

  const login = await request(app)
    .post('/api/v1/auth/login-otp')
    .send({ email: credentials.email, password: credentials.password })
    .expect(200);
  const verified = await request(app)
    .post('/api/v1/auth/verify-otp')
    .send({ userId: login.body.data.userId, otp: login.body.data.demoOtp })
    .expect(200);

  assert.equal(verified.body.data.user.role, 'admin');
  assert.equal(verified.body.data.user.tenantId, credentials.tenantId);
  await request(app)
    .get('/api/v1/admin/users')
    .set('Authorization', `Bearer ${verified.body.data.accessToken}`)
    .expect(200);
  const overview = await request(app)
    .get('/api/v1/admin/overview')
    .set('Authorization', `Bearer ${verified.body.data.accessToken}`)
    .expect(200);
  assert.ok(Array.isArray(overview.body.data.pendingOrders));

  await request(app)
    .post('/api/v1/auth/login-otp')
    .send({ email: credentials.email, password: 'different-password' })
    .expect(401);
});
