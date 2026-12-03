import test from 'node:test';
import assert from 'node:assert/strict';
import type { NextFunction, Request, Response } from 'express';
import {
  createSessionToken,
  getConfiguredAdminPassword,
  getSessionSecret,
  isAdminAuthConfigured,
  isAdminRequest,
  requireAdminAuth,
  verifyAdminPassword,
  verifySessionToken,
} from './auth';

function withEnv(vars: { ADMIN_PASSWORD?: string; SESSION_SECRET?: string }, fn: () => void): void {
  const prevPass = process.env.ADMIN_PASSWORD;
  const prevSecret = process.env.SESSION_SECRET;
  if (vars.ADMIN_PASSWORD === undefined) {
    delete process.env.ADMIN_PASSWORD;
  } else {
    process.env.ADMIN_PASSWORD = vars.ADMIN_PASSWORD;
  }
  if (vars.SESSION_SECRET === undefined) {
    delete process.env.SESSION_SECRET;
  } else {
    process.env.SESSION_SECRET = vars.SESSION_SECRET;
  }
  try {
    fn();
  } finally {
    if (prevPass === undefined) delete process.env.ADMIN_PASSWORD;
    else process.env.ADMIN_PASSWORD = prevPass;
    if (prevSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSecret;
  }
}

test('admin auth has no hardcoded password or secret fallback', () => {
  withEnv({ ADMIN_PASSWORD: undefined, SESSION_SECRET: undefined }, () => {
    assert.equal(getConfiguredAdminPassword(), null);
    assert.equal(getSessionSecret(), null);
    assert.equal(isAdminAuthConfigured(), false);
    assert.equal(verifyAdminPassword('kova-admin-2026'), false);
    assert.equal(verifyAdminPassword(''), false);
    assert.throws(() => createSessionToken(), /ADMIN_PASSWORD and SESSION_SECRET/);
    assert.equal(verifySessionToken('anything.here'), false);
  });
});

test('verifyAdminPassword checks candidate strictly against ADMIN_PASSWORD env var', () => {
  withEnv(
    { ADMIN_PASSWORD: 'My-Super-Secret-Password!', SESSION_SECRET: '0123456789abcdef0123456789abcdef' },
    () => {
      assert.equal(isAdminAuthConfigured(), true);
      assert.equal(verifyAdminPassword('My-Super-Secret-Password!'), true);
      assert.equal(verifyAdminPassword('kova-admin-2026'), false);
      assert.equal(verifyAdminPassword('wrong-pass'), false);
      assert.equal(verifyAdminPassword(''), false);
    }
  );
});

test('SESSION_SECRET signs and verifies session tokens and rejects tampering or secret/password rotation', () => {
  let token = '';
  withEnv(
    { ADMIN_PASSWORD: 'env-password-1', SESSION_SECRET: 'secret-one-32-chars-minimum-value' },
    () => {
      token = createSessionToken();
      assert.equal(verifySessionToken(token), true);
      const [payload, sig] = token.split('.');
      assert.equal(verifySessionToken(`${payload}.tampered${sig}`), false);
      assert.equal(verifySessionToken('invalid-token'), false);
    }
  );

  // Changing SESSION_SECRET invalidates existing token
  withEnv(
    { ADMIN_PASSWORD: 'env-password-1', SESSION_SECRET: 'secret-two-different-value-12345' },
    () => {
      assert.equal(verifySessionToken(token), false);
    }
  );

  // Rotating ADMIN_PASSWORD invalidates existing token
  withEnv(
    { ADMIN_PASSWORD: 'env-password-2', SESSION_SECRET: 'secret-one-32-chars-minimum-value' },
    () => {
      assert.equal(verifySessionToken(token), false);
    }
  );
});

test('requireAdminAuth blocks unauthenticated requests with 401 and allows valid signed cookie', () => {
  withEnv(
    { ADMIN_PASSWORD: 'admin-test-pass', SESSION_SECRET: 'session-test-secret-32-characters' },
    () => {
      const token = createSessionToken();

      // Unauthenticated request -> 401
      const unauthReq = { headers: {} } as Request;
      let statusCode = 0;
      let jsonBody: unknown = null;
      let nextCalled = false;
      const res = {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(body: unknown) {
          jsonBody = body;
          return this;
        },
      } as unknown as Response;
      const next: NextFunction = () => {
        nextCalled = true;
      };

      assert.equal(isAdminRequest(unauthReq), false);
      requireAdminAuth(unauthReq, res, next);
      assert.equal(statusCode, 401);
      assert.deepEqual(jsonBody, { error: 'Admin authentication required.' });
      assert.equal(nextCalled, false);

      // Authenticated request -> next()
      const authReq = {
        headers: { cookie: `kova_admin_session=${encodeURIComponent(token)}` },
      } as Request;
      let authNextCalled = false;
      requireAdminAuth(authReq, res, () => {
        authNextCalled = true;
      });
      assert.equal(isAdminRequest(authReq), true);
      assert.equal(authNextCalled, true);
    }
  );
});
