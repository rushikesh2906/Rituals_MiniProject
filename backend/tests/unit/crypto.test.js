import assert from 'node:assert/strict';
import test from 'node:test';
import { decryptSecret, encryptSecret, generateNumericOtp, sha256 } from '../../src/utils/crypto.js';

test('encryptSecret and decryptSecret round-trip 4-digit delivery OTP', () => {
  const otp = generateNumericOtp(4);
  assert.match(otp, /^\d{4}$/);
  const enc = encryptSecret(otp);
  assert.notEqual(enc, otp);
  assert.equal(decryptSecret(enc), otp);
});

test('generateNumericOtp(6) produces 6 digits and sha256 is deterministic', () => {
  const code = generateNumericOtp(6);
  assert.match(code, /^\d{6}$/);
  assert.equal(sha256(code), sha256(code));
});
