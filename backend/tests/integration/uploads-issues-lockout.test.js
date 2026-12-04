import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import request from 'supertest';
import { processNextOutboxEvent } from '../../src/jobs/outboxWorker.js';
import { OutboxEventModel } from '../../src/models/OutboxEvent.js';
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

test('Multer upload validates role and magic bytes, then serves the GridFS image', async () => {
  const aarav = await loginSeedUser('aarav.24@campus.edu');
  const manager = await loginSeedUser('manager@chaipoint.campus');

  const validPng = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
  const spoofedPng = Buffer.from('not-a-real-png-file');

  // Customer cannot upload
  await request(app)
    .post('/api/v1/uploads/image')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .attach('image', validPng, { filename: 'menu.png', contentType: 'image/png' })
    .expect(403);

  // Spoofed PNG rejected by magic-byte check
  await request(app)
    .post('/api/v1/uploads/image')
    .set('Authorization', `Bearer ${manager.accessToken}`)
    .attach('image', spoofedPng, { filename: 'bad.png', contentType: 'image/png' })
    .expect(400);

  // Valid PNG succeeds and returns a stable API image URL
  const okRes = await request(app)
    .post('/api/v1/uploads/image')
    .set('Authorization', `Bearer ${manager.accessToken}`)
    .attach('image', validPng, { filename: 'chai.png', contentType: 'image/png' })
    .expect(201);

  assert.match(okRes.body.data.imageUrl, /^\/api\/v1\/uploads\/[a-f\d]{24}$/i);
  const imageRes = await request(app)
    .get(okRes.body.data.imageUrl)
    .buffer(true)
    .parse((response, callback) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.on('end', () => callback(null, Buffer.concat(chunks)));
    })
    .expect(200);
  assert.equal(imageRes.headers['content-type'], 'image/png');
  assert.deepEqual(imageRes.body, validPng);
});

test('Delivery OTP locks after 3 invalid attempts, support issues resolve, and user suspension blocks access', async () => {
  const rohan = await loginSeedUser('rohan.m@campus.edu');
  const manager = await loginSeedUser('manager@chaipoint.campus');
  const worker = await loginSeedUser('devender@rituals.ops');
  const admin = await loginSeedUser('ops@rituals.campus');

  const ordRes = await request(app)
    .post('/api/v1/orders/individual')
    .set('Authorization', `Bearer ${rohan.accessToken}`)
    .send({
      restaurantId: 'rest-chai',
      meetingPoint: 'Hostel B',
      items: [{ productId: 'bun-maska', qty: 1, expectedPricePaise: 3500 }],
      idempotencyKey: 'idem-lockout-1',
    })
    .expect(201);
  const order = ordRes.body.data;

  await request(app)
    .post(`/api/v1/manager/orders/${order.id}/pack`)
    .set('Authorization', `Bearer ${manager.accessToken}`)
    .expect(200);

  await request(app)
    .post(`/api/v1/worker/orders/${order.id}/coming`)
    .set('Authorization', `Bearer ${worker.accessToken}`)
    .expect(200);

  const wrongOtp = order.deliveryOtp === '9999' ? '8888' : '9999';
  await request(app)
    .post(`/api/v1/worker/orders/${order.id}/verify-otp`)
    .set('Authorization', `Bearer ${worker.accessToken}`)
    .send({ otp: wrongOtp })
    .expect(401);
  await request(app)
    .post(`/api/v1/worker/orders/${order.id}/verify-otp`)
    .set('Authorization', `Bearer ${worker.accessToken}`)
    .send({ otp: wrongOtp })
    .expect(401);
  await request(app)
    .post(`/api/v1/worker/orders/${order.id}/verify-otp`)
    .set('Authorization', `Bearer ${worker.accessToken}`)
    .send({ otp: wrongOtp })
    .expect(423);

  // Even valid OTP fails once locked
  await request(app)
    .post(`/api/v1/worker/orders/${order.id}/verify-otp`)
    .set('Authorization', `Bearer ${worker.accessToken}`)
    .send({ otp: order.deliveryOtp })
    .expect(423);

  // Support issue flow
  const issueRes = await request(app)
    .post('/api/v1/issues')
    .set('Authorization', `Bearer ${rohan.accessToken}`)
    .send({ orderCode: order.orderCode, description: 'OTP locked at gate' })
    .expect(201);
  const resolvedRes = await request(app)
    .patch(`/api/v1/admin/issues/${issueRes.body.data.id}/resolve`)
    .set('Authorization', `Bearer ${admin.accessToken}`)
    .expect(200);
  assert.equal(resolvedRes.body.data.status, 'resolved');

  // Outbox worker processes queued events cleanly
  let guard = 0;
  while ((await processNextOutboxEvent(Date.now())) && guard < 20) {
    guard += 1;
  }
  const pendingOutbox = await OutboxEventModel.countDocuments({ status: 'pending' });
  assert.equal(pendingOutbox, 0);

  // Admin suspends Rohan -> Rohan's existing token is immediately rejected
  await request(app)
    .patch(`/api/v1/admin/users/${rohan.user.id}/status`)
    .set('Authorization', `Bearer ${admin.accessToken}`)
    .send({ status: 'suspended' })
    .expect(200);

  await request(app)
    .get('/api/v1/orders')
    .set('Authorization', `Bearer ${rohan.accessToken}`)
    .expect(403);
});
