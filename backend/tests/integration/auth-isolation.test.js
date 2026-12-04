import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import request from 'supertest';
import { setupTestDb, teardownTestDb } from '../fixtures/testApp.js';

let app;

async function loginSeedUser(email, password = 'TestPassword123!') {
  const otpRes = await request(app)
    .post('/api/v1/auth/login-otp')
    .send({ email, password })
    .expect(200);
  const { userId, demoOtp } = otpRes.body.data;
  const verifyRes = await request(app)
    .post('/api/v1/auth/verify-otp')
    .send({ userId, otp: demoOtp })
    .expect(200);
  return verifyRes.body.data;
}

before(async () => {
  app = await setupTestDb();
});

after(async () => {
  await teardownTestDb();
});

test('GET /api/v1/health returns connected db status', async () => {
  const res = await request(app).get('/api/v1/health').expect(200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.db, 'connected');
});

test('Public campus catalog is readable without a session and remains tenant-scoped', async () => {
  const northCatalog = await request(app)
    .get('/api/v1/restaurants/public?tenantId=north-campus')
    .expect(200);
  assert.ok(northCatalog.body.data.restaurants.length > 0);
  assert.ok(northCatalog.body.data.products.length > 0);
  assert.ok(northCatalog.body.data.restaurants.every((restaurant) => restaurant.tenantId === 'north-campus'));
  assert.ok(northCatalog.body.data.products.every((product) => product.tenantId === 'north-campus'));
  assert.ok(northCatalog.body.data.restaurants.every((restaurant) => restaurant.active));
  assert.ok(northCatalog.body.data.products.every((product) => product.active));
  assert.equal('extraChargePaise' in northCatalog.body.data, false);
  assert.equal('activeAd' in northCatalog.body.data, false);

  const southCatalog = await request(app)
    .get('/api/v1/restaurants/public?tenantId=south-eng')
    .expect(200);
  assert.ok(southCatalog.body.data.products.every((product) => product.tenantId === 'south-eng'));
  await request(app).get('/api/v1/restaurants/public').expect(400);
});

test('Registration, Email OTP verification, replay rejection, refresh rotation, and logout revocation', async () => {
  const reg = await request(app)
    .post('/api/v1/auth/register')
    .send({
      name: 'Kabir Verma',
      email: 'kabir.verma@campus.edu',
      publicId: '@kabir_99',
      password: 'Password123!',
      tenantId: 'north-campus',
    })
    .expect(201);

  const { pendingUserId, demoOtp } = reg.body.data;
  assert.ok(pendingUserId);
  assert.match(demoOtp, /^\d{6}$/);

  // Duplicate email rejected
  await request(app)
    .post('/api/v1/auth/register')
    .send({
      name: 'Kabir Clone',
      email: 'kabir.verma@campus.edu',
      publicId: '@kabir_clone',
      password: 'Password123!',
      tenantId: 'north-campus',
    })
    .expect(409);

  // Wrong OTP fails
  await request(app)
    .post('/api/v1/auth/verify-otp')
    .send({ userId: pendingUserId, otp: '000000' })
    .expect(401);

  // Valid OTP activates and returns tokens
  const verified = await request(app)
    .post('/api/v1/auth/verify-otp')
    .send({ userId: pendingUserId, otp: demoOtp })
    .expect(200);
  const { accessToken, refreshToken, user } = verified.body.data;
  assert.equal(user.status, 'active');
  assert.equal(user.emailVerified, true);

  // Replayed OTP fails
  await request(app)
    .post('/api/v1/auth/verify-otp')
    .send({ userId: pendingUserId, otp: demoOtp })
    .expect(401);

  // Refresh rotation works
  const rotated = await request(app)
    .post('/api/v1/auth/refresh')
    .send({ refreshToken })
    .expect(200);
  const newRefresh = rotated.body.data.refreshToken;
  assert.notEqual(newRefresh, refreshToken);

  // Reusing old refresh token fails and revokes chain
  await request(app).post('/api/v1/auth/refresh').send({ refreshToken }).expect(401);

  // Re-login and test logout revocation
  const session2 = await loginSeedUser('kabir.verma@campus.edu', 'Password123!');
  await request(app)
    .post('/api/v1/auth/logout')
    .set('Authorization', `Bearer ${session2.accessToken}`)
    .send({ refreshToken: session2.refreshToken })
    .expect(200);

  await request(app)
    .post('/api/v1/auth/refresh')
    .send({ refreshToken: session2.refreshToken })
    .expect(401);
});

test('Delivery worker registration requires email verification and administrator approval', async () => {
  const registration = await request(app)
    .post('/api/v1/auth/register-worker')
    .send({
      name: 'New Delivery Worker',
      email: 'new.worker@campus.edu',
      publicId: '@new_delivery_worker',
      password: 'Password123!',
      tenantId: 'north-campus',
    })
    .expect(201);
  const { pendingUserId, demoOtp } = registration.body.data;
  assert.ok(pendingUserId);
  assert.match(demoOtp, /^\d{6}$/);

  const admin = await loginSeedUser('ops@rituals.campus');
  await request(app)
    .patch(`/api/v1/admin/users/${pendingUserId}/status`)
    .set('Authorization', `Bearer ${admin.accessToken}`)
    .send({ status: 'active' })
    .expect(400);

  const verified = await request(app)
    .post('/api/v1/auth/verify-otp')
    .send({ userId: pendingUserId, otp: demoOtp })
    .expect(200);
  assert.equal(verified.body.data.pendingApproval, true);
  assert.equal(verified.body.data.user.status, 'pending');
  assert.equal(verified.body.data.user.emailVerified, true);
  assert.equal(verified.body.data.accessToken, undefined);

  await request(app)
    .post('/api/v1/auth/login-otp')
    .send({ email: 'new.worker@campus.edu', password: 'Password123!' })
    .expect(403);

  const listedUsers = await request(app)
    .get('/api/v1/admin/users')
    .set('Authorization', `Bearer ${admin.accessToken}`)
    .expect(200);
  const pendingWorker = listedUsers.body.data.find((user) => user.id === pendingUserId);
  assert.equal(pendingWorker.status, 'pending');
  assert.equal(pendingWorker.emailVerified, true);

  const approved = await request(app)
    .patch(`/api/v1/admin/users/${pendingUserId}/status`)
    .set('Authorization', `Bearer ${admin.accessToken}`)
    .send({ status: 'active' })
    .expect(200);
  assert.equal(approved.body.data.status, 'active');

  const workerSession = await loginSeedUser('new.worker@campus.edu', 'Password123!');
  assert.equal(workerSession.user.role, 'worker');
  const workerOrders = await request(app)
    .get('/api/v1/worker/orders')
    .set('Authorization', `Bearer ${workerSession.accessToken}`)
    .expect(200);
  assert.deepEqual(workerOrders.body.data, []);
});

test('Multi-tenant isolation and social graph rules', async () => {
  const aarav = await loginSeedUser('aarav.24@campus.edu');

  // Forged tenant header rejected
  await request(app)
    .get('/api/v1/restaurants')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .set('x-tenant-id', 'south-eng')
    .expect(403);

  // Cross-tenant lookup returns null and never exposes private email
  const crossLookup = await request(app)
    .get('/api/v1/users/lookup?publicId=@meera_se')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .expect(200);
  assert.equal(crossLookup.body.data, null);

  // Same-tenant lookup hides private email
  const validLookup = await request(app)
    .get('/api/v1/users/lookup?publicId=@priya_s')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .expect(200);
  assert.equal(validLookup.body.data.publicId, '@priya_s');
  assert.equal(validLookup.body.data.email, undefined);

  // Self-follow rejected
  await request(app)
    .post('/api/v1/follows')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .send({ targetUserId: aarav.user.id })
    .expect(400);

  // Cross-tenant follow rejected
  await request(app)
    .post('/api/v1/follows')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .send({ targetUserId: 'u-meera-south' })
    .expect(404);

  // Repeated follow is idempotent
  await request(app)
    .post('/api/v1/follows')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .send({ targetUserId: 'u-priya' })
    .expect(201);
  await request(app)
    .post('/api/v1/follows')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .send({ targetUserId: 'u-priya' })
    .expect(201);

  const followingRes = await request(app)
    .get('/api/v1/follows')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .expect(200);
  const priyaEdges = followingRes.body.data.edges.filter((e) => e.followingId === 'u-priya');
  assert.equal(priyaEdges.length, 1);
});

test('First administrator bootstrap requires the setup token and can only be claimed once', async () => {
  const { UserModel } = await import('../../src/models/User.js');
  const setupToken = process.env.ADMIN_BOOTSTRAP_TOKEN;
  const validRegistration = {
    name: 'Initial Admin',
    email: 'initial.admin@campus.edu',
    publicId: '@initial_admin',
    password: 'Password123!',
    tenantId: 'north-campus',
    setupToken,
  };

  const seededStatus = await request(app).get('/api/v1/auth/admin-bootstrap-status').expect(200);
  assert.equal(seededStatus.body.data.available, false);
  await request(app)
    .post('/api/v1/auth/bootstrap-admin')
    .send(validRegistration)
    .expect(409);

  await UserModel.deleteMany({ role: 'admin' });
  const availableStatus = await request(app).get('/api/v1/auth/admin-bootstrap-status').expect(200);
  assert.equal(availableStatus.body.data.available, true);

  await request(app)
    .post('/api/v1/auth/bootstrap-admin')
    .send({ ...validRegistration, setupToken: 'invalid-first-admin-token-32-characters' })
    .expect(401);

  const concurrentRegistrations = await Promise.all([
    request(app).post('/api/v1/auth/bootstrap-admin').send(validRegistration),
    request(app)
      .post('/api/v1/auth/bootstrap-admin')
      .send({
        ...validRegistration,
        email: 'second.initial.admin@campus.edu',
        publicId: '@second_initial_admin',
      }),
  ]);
  const successfulRegistrations = concurrentRegistrations.filter((response) => response.status === 201);
  assert.equal(successfulRegistrations.length, 1);
  assert.equal(concurrentRegistrations.filter((response) => response.status === 409).length, 1);
  const registration = successfulRegistrations[0];
  assert.ok(registration.body.data.pendingUserId);
  assert.match(registration.body.data.demoOtp, /^\d{6}$/);

  const activated = await request(app)
    .post('/api/v1/auth/verify-otp')
    .send({
      userId: registration.body.data.pendingUserId,
      otp: registration.body.data.demoOtp,
    })
    .expect(200);
  assert.equal(activated.body.data.user.role, 'admin');
  assert.equal(activated.body.data.user.status, 'active');

  const completedStatus = await request(app).get('/api/v1/auth/admin-bootstrap-status').expect(200);
  assert.equal(completedStatus.body.data.available, false);
  await request(app)
    .post('/api/v1/auth/bootstrap-admin')
    .send({ ...validRegistration, email: 'another.admin@campus.edu', publicId: '@another_admin' })
    .expect(409);
});
