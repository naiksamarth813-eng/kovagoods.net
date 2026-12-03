import crypto from 'node:crypto';

function getRazorpayKeyId(): string | undefined {
  const val = (process.env.RAZORPAY_KEY_ID || process.env.API_KEY)?.trim();
  return val || undefined;
}

function getRazorpayKeySecret(): string | undefined {
  const val = (process.env.RAZORPAY_KEY_SECRET || process.env.TEST_KEY_SECRET)?.trim();
  return val || undefined;
}

function getSigningSecret(): string {
  return getRazorpayKeySecret() || 'kova_rzp_test_local_secret_2026';
}

export interface RazorpayConfigStatus {
  mode: 'razorpay_live_test' | 'simulator';
  keyId: string;
}

export function getRazorpayConfig(): RazorpayConfigStatus {
  const keyId = getRazorpayKeyId();
  const keySecret = getRazorpayKeySecret();
  if (keyId && keySecret) {
    return { mode: 'razorpay_live_test', keyId };
  }
  return { mode: 'simulator', keyId: 'rzp_test_kova_simulator' };
}

export async function createRazorpayOrder(amountInr: number, receipt: string): Promise<{
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
  mode: 'razorpay_live_test' | 'simulator';
  keyId: string;
}> {
  const amountPaise = Math.max(100, Math.round(amountInr * 100));
  const config = getRazorpayConfig();

  if (config.mode === 'razorpay_live_test') {
    const keySecret = getRazorpayKeySecret()!;
    const auth = Buffer.from(`${config.keyId}:${keySecret}`).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt,
        notes: { store: 'Kova Goods' },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Razorpay order creation failed: ${errorText}`);
    }

    const data = (await response.json()) as { id: string; amount: number; currency: string };
    return {
      razorpayOrderId: data.id,
      amountPaise: data.amount,
      currency: data.currency,
      mode: 'razorpay_live_test',
      keyId: config.keyId,
    };
  }

  return {
    razorpayOrderId: `order_test_${crypto.randomBytes(6).toString('hex')}`,
    amountPaise,
    currency: 'INR',
    mode: 'simulator',
    keyId: config.keyId,
  };
}

export function signTestRazorpayPayment(orderId: string, paymentId: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
}

export function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string
): boolean {
  const expected = signTestRazorpayPayment(orderId, paymentId);
  const actualBuf = Buffer.from(signature, 'utf8');
  const expectedBuf = Buffer.from(expected, 'utf8');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}
