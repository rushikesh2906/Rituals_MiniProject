import assert from 'node:assert/strict';
import test from 'node:test';
import { splitIntegerPaise } from '../../src/utils/money.js';

test('splitIntegerPaise splits 10000 / 3 into [3334, 3333, 3333] conserving sum', () => {
  const shares = splitIntegerPaise(10000, 3);
  assert.deepEqual(shares, [3334, 3333, 3333]);
  assert.equal(
    shares.reduce((a, b) => a + b, 0),
    10000
  );
});

test('splitIntegerPaise handles single participant, zero fee, and non-positive count', () => {
  assert.deepEqual(splitIntegerPaise(4000, 1), [4000]);
  assert.deepEqual(splitIntegerPaise(0, 4), [0, 0, 0, 0]);
  assert.deepEqual(splitIntegerPaise(4000, 0), []);
});
