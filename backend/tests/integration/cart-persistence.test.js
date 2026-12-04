import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import request from 'supertest';
import { setupTestDb, teardownTestDb } from '../fixtures/testApp.js';

let app;

async function login(email) {
  const loginResponse = await request(app)
    .post('/api/v1/auth/login-otp')
    .send({ email, password: 'TestPassword123!' })
    .expect(200);
  const { userId, demoOtp } = loginResponse.body.data;
  const verifyResponse = await request(app)
    .post('/api/v1/auth/verify-otp')
    .send({ userId, otp: demoOtp })
    .expect(200);
  return verifyResponse.body.data.accessToken;
}

before(async () => {
  app = await setupTestDb();
});

after(async () => {
  await teardownTestDb();
});

test('cart persists across requests and remains scoped to its authenticated owner', async () => {
  const aaravToken = await login('aarav.24@campus.edu');
  const ananyaToken = await login('ananya.k@campus.edu');
  const cart = {
    restaurantId: 'rest-chai',
    mode: 'group',
    groupId: 'group-123',
    meetingPoint: 'Hostel B',
    items: [{ productId: 'bun-maska', name: 'Bun Maska', unitPricePaise: 3500, qty: 2 }],
    lastValidatedPriceSnapshot: { 'bun-maska': 3500 },
  };

  await request(app)
    .put('/api/v1/cart')
    .set('Authorization', `Bearer ${aaravToken}`)
    .send(cart)
    .expect(200);

  const restored = await request(app)
    .get('/api/v1/cart')
    .set('Authorization', `Bearer ${aaravToken}`)
    .expect(200);
  assert.equal(restored.body.data.restaurantId, cart.restaurantId);
  assert.equal(restored.body.data.groupId, cart.groupId);
  assert.deepEqual(restored.body.data.items, cart.items);

  const otherUserCart = await request(app)
    .get('/api/v1/cart')
    .set('Authorization', `Bearer ${ananyaToken}`)
    .expect(200);
  assert.deepEqual(otherUserCart.body.data.items, []);

  await request(app)
    .put('/api/v1/cart')
    .set('Authorization', `Bearer ${aaravToken}`)
    .send({ ...cart, mode: 'individual', groupId: undefined })
    .expect(200);
  const updated = await request(app)
    .get('/api/v1/cart')
    .set('Authorization', `Bearer ${aaravToken}`)
    .expect(200);
  assert.equal(updated.body.data.groupId, undefined);
});
