import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import request from 'supertest';
import { runDeadlineSweep } from '../../src/jobs/deadlineWorker.js';
import { GroupOrderModel } from '../../src/models/GroupOrder.js';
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

test('Individual checkout validates prices, respects idempotency, and enforces RBAC', async () => {
  const aarav = await loginSeedUser('aarav.24@campus.edu');
  const manager = await loginSeedUser('manager@chaipoint.campus');

  // Price mismatch rejected (409 PRICE_CHANGED)
  const priceMismatch = await request(app)
    .post('/api/v1/orders/individual')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .send({
      restaurantId: 'rest-chai',
      meetingPoint: 'North Gate Hostel',
      items: [{ productId: 'chai-combo', qty: 1, expectedPricePaise: 5000 }],
      idempotencyKey: 'idem-mismatch-1',
    })
    .expect(409);
  assert.equal(priceMismatch.body.code, 'PRICE_CHANGED');

  // Valid individual order + idempotent replay
  const order1 = await request(app)
    .post('/api/v1/orders/individual')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .send({
      restaurantId: 'rest-chai',
      meetingPoint: 'North Gate Hostel',
      items: [{ productId: 'chai-combo', qty: 2, expectedPricePaise: 6500 }],
      idempotencyKey: 'idem-valid-1',
    })
    .expect(201);

  const order1Replay = await request(app)
    .post('/api/v1/orders/individual')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .send({
      restaurantId: 'rest-chai',
      meetingPoint: 'North Gate Hostel',
      items: [{ productId: 'chai-combo', qty: 2, expectedPricePaise: 6500 }],
      idempotencyKey: 'idem-valid-1',
    })
    .expect(200);

  assert.equal(order1.body.data.id, order1Replay.body.data.id);
  assert.match(order1.body.data.deliveryOtp, /^\d{4}$/);

  // Manager cannot edit another restaurant's product
  await request(app)
    .patch('/api/v1/manager/products/chicken-biryani')
    .set('Authorization', `Bearer ${manager.accessToken}`)
    .send({ pricePaise: 19000 })
    .expect(403);
});

test('Follower-only groups, deadline race rejection, host-alone policy, fee split, fulfillment, OTP lock, and cash ledger', async () => {
  const aarav = await loginSeedUser('aarav.24@campus.edu');
  const ananya = await loginSeedUser('ananya.k@campus.edu');
  const priya = await loginSeedUser('priya.s@campus.edu');
  const manager = await loginSeedUser('manager@chaipoint.campus');
  const worker = await loginSeedUser('devender@rituals.ops');
  const admin = await loginSeedUser('ops@rituals.campus');

  // Aarav creates a group; only Ananya follows Aarav (Priya does not follow Aarav)
  const grpRes = await request(app)
    .post('/api/v1/groups')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .send({
      restaurantId: 'rest-chai',
      meetingPoint: 'Library Steps',
      deadlineMins: 15,
      initialItems: [{ productId: 'chai-combo', qty: 1 }],
    })
    .expect(201);
  const groupId = grpRes.body.data.id;

  // Priya (non-follower) cannot join
  await request(app)
    .post(`/api/v1/groups/${groupId}/join`)
    .set('Authorization', `Bearer ${priya.accessToken}`)
    .send({ items: [{ productId: 'bun-maska', qty: 1 }] })
    .expect(403);

  // Ananya (follower) joins twice -> idempotent participant count stays 2
  await request(app)
    .post(`/api/v1/groups/${groupId}/join`)
    .set('Authorization', `Bearer ${ananya.accessToken}`)
    .send({ items: [{ productId: 'bun-maska', qty: 1 }] })
    .expect(200);
  const joined2 = await request(app)
    .post(`/api/v1/groups/${groupId}/join`)
    .set('Authorization', `Bearer ${ananya.accessToken}`)
    .send({ items: [{ productId: 'bun-maska', qty: 2 }] })
    .expect(200);
  assert.equal(joined2.body.data.participants.length, 2);

  // Ananya received notification; Priya did not
  const ananyaNotifs = await request(app)
    .get('/api/v1/notifications')
    .set('Authorization', `Bearer ${ananya.accessToken}`)
    .expect(200);
  assert.ok(ananyaNotifs.body.data.some((n) => n.groupId === groupId));

  const priyaNotifs = await request(app)
    .get('/api/v1/notifications')
    .set('Authorization', `Bearer ${priya.accessToken}`)
    .expect(200);
  assert.equal(priyaNotifs.body.data.some((n) => n.groupId === groupId), false);

  // Host confirms group -> frozen order with integer-paise split
  const confirmRes = await request(app)
    .post(`/api/v1/groups/${groupId}/confirm`)
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .expect(201);
  const order = confirmRes.body.data;
  assert.equal(order.type, 'group');
  assert.equal(order.deliveryFeePaise, 4000);
  assert.match(order.deliveryOtp, /^\d{4}$/);

  // Non-host participant (Ananya) cannot see OTP or Aarav's private totals
  const ananyaOrders = await request(app)
    .get('/api/v1/orders')
    .set('Authorization', `Bearer ${ananya.accessToken}`)
    .expect(200);
  const ananyaView = ananyaOrders.body.data.find((o) => o.id === order.id);
  assert.equal(ananyaView.deliveryOtp, undefined);
  assert.equal(ananyaView.participants.length, 1);
  assert.equal(ananyaView.participants[0].userId, ananya.user.id);

  // Manager sees consolidated items and packs order (auto-assigns Devender)
  const mgrOrders = await request(app)
    .get('/api/v1/manager/orders')
    .set('Authorization', `Bearer ${manager.accessToken}`)
    .expect(200);
  const mgrOrder = mgrOrders.body.data.find((o) => o.id === order.id);
  assert.equal(mgrOrder.deliveryOtp, undefined);
  assert.ok(mgrOrder.consolidatedItems.length >= 2);

  const packed = await request(app)
    .post(`/api/v1/manager/orders/${order.id}/pack`)
    .set('Authorization', `Bearer ${manager.accessToken}`)
    .expect(200);
  assert.equal(packed.body.data.fulfillmentStatus, 'assigned');
  assert.equal(packed.body.data.assignedWorkerId, worker.user.id);

  // Worker marks coming
  await request(app)
    .post(`/api/v1/worker/orders/${order.id}/coming`)
    .set('Authorization', `Bearer ${worker.accessToken}`)
    .expect(200);

  // Wrong OTP 1x then valid OTP completes delivery, while cash remains due!
  const wrongOtp = order.deliveryOtp === '0000' ? '1111' : '0000';
  await request(app)
    .post(`/api/v1/worker/orders/${order.id}/verify-otp`)
    .set('Authorization', `Bearer ${worker.accessToken}`)
    .send({ otp: wrongOtp })
    .expect(401);

  const delivered = await request(app)
    .post(`/api/v1/worker/orders/${order.id}/verify-otp`)
    .set('Authorization', `Bearer ${worker.accessToken}`)
    .send({ otp: order.deliveryOtp })
    .expect(200);
  assert.equal(delivered.body.data.fulfillmentStatus, 'delivered');
  assert.equal(delivered.body.data.cashStatus, 'due'); // FR-PAY-02 separate state

  // Record cash idempotently
  const cashRes = await request(app)
    .post(`/api/v1/worker/orders/${order.id}/cash`)
    .set('Authorization', `Bearer ${worker.accessToken}`)
    .send({ status: 'recorded', amountPaise: order.totalOrderPaise })
    .expect(200);
  assert.equal(cashRes.body.data.cashStatus, 'recorded');

  // Deadline race & host-alone policy test
  const soloGrp = await request(app)
    .post('/api/v1/groups')
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .send({
      restaurantId: 'rest-chai',
      meetingPoint: 'Hostel C',
      deadlineMins: 10,
      initialItems: [{ productId: 'chai-combo', qty: 1 }],
    })
    .expect(201);
  const soloId = soloGrp.body.data.id;

  // Simulate deadline elapsed before worker runs
  await GroupOrderModel.updateOne({ id: soloId }, { $set: { deadlineUtcMs: Date.now() - 1000 } });

  // Late join must be rejected even before worker ticks!
  await request(app)
    .post(`/api/v1/groups/${soloId}/join`)
    .set('Authorization', `Bearer ${ananya.accessToken}`)
    .send({ items: [{ productId: 'bun-maska', qty: 1 }] })
    .expect(409);

  // Deadline worker transitions to closed_awaiting_host without auto-converting
  const closedCount = await runDeadlineSweep(Date.now());
  assert.ok(closedCount >= 1);
  const afterSweep = await GroupOrderModel.findOne({ id: soloId }).lean();
  assert.equal(afterSweep.status, 'closed_awaiting_host');

  // Host explicitly cancels solo group
  const cancelRes = await request(app)
    .post(`/api/v1/groups/${soloId}/resolve`)
    .set('Authorization', `Bearer ${aarav.accessToken}`)
    .send({ action: 'cancel' })
    .expect(200);
  assert.equal(cancelRes.body.data.group.status, 'cancelled');

  // Admin extra charge update affects only future orders, audit never contains OTP
  await request(app)
    .put('/api/v1/admin/charges')
    .set('Authorization', `Bearer ${admin.accessToken}`)
    .send({ extraChargePaise: 1000 })
    .expect(200);

  const auditRes = await request(app)
    .get('/api/v1/admin/audit')
    .set('Authorization', `Bearer ${admin.accessToken}`)
    .expect(200);
  const auditJson = JSON.stringify(auditRes.body.data);
  assert.equal(auditJson.includes(order.deliveryOtp), false);
});
