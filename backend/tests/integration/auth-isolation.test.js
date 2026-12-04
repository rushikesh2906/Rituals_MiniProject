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
