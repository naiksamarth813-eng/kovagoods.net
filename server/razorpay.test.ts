import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { getRazorpayConfig, verifyRazorpaySignature } from './razorpay';

test('getRazorpayConfig supports RAZORPAY_KEY_* and API_KEY/TEST_KEY_SECRET', () => {
  const prev = {
    RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
    RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
    API_KEY: process.env.API_KEY,
    TEST_KEY_SECRET: process.env.TEST_KEY_SECRET,
  };

  try {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.API_KEY;
    delete process.env.TEST_KEY_SECRET;
    assert.equal(getRazorpayConfig().mode, 'simulator');

    process.env.API_KEY = 'rzp_test_unit_key';
    process.env.TEST_KEY_SECRET = 'unit_secret_123';
    assert.deepEqual(getRazorpayConfig(), {
      mode: 'razorpay_live_test',
      keyId: 'rzp_test_unit_key',
    });

    const sig = crypto
      .createHmac('sha256', 'unit_secret_123')
      .update('order_123|pay_456')
      .digest('hex');
    assert.equal(verifyRazorpaySignature('order_123', 'pay_456', sig), true);
    assert.equal(verifyRazorpaySignature('order_123', 'pay_456', 'invalid_sig'), false);
  } finally {
    if (prev.RAZORPAY_KEY_ID !== undefined) process.env.RAZORPAY_KEY_ID = prev.RAZORPAY_KEY_ID;
    else delete process.env.RAZORPAY_KEY_ID;
    if (prev.RAZORPAY_KEY_SECRET !== undefined) process.env.RAZORPAY_KEY_SECRET = prev.RAZORPAY_KEY_SECRET;
    else delete process.env.RAZORPAY_KEY_SECRET;
    if (prev.API_KEY !== undefined) process.env.API_KEY = prev.API_KEY;
    else delete process.env.API_KEY;
    if (prev.TEST_KEY_SECRET !== undefined) process.env.TEST_KEY_SECRET = prev.TEST_KEY_SECRET;
    else delete process.env.TEST_KEY_SECRET;
  }
});
