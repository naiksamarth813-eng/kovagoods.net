import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const ADMIN_COOKIE_NAME = 'kova_admin_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export function getConfiguredAdminPassword(): string | null {
  const value = process.env.ADMIN_PASSWORD?.trim();
  return value ? value : null;
}

export function getSessionSecret(): string | null {
  const value = process.env.SESSION_SECRET?.trim();
  return value ? value : null;
}

export function isAdminAuthConfigured(): boolean {
  return Boolean(getConfiguredAdminPassword() && getSessionSecret());
}

function getPasswordVersion(password: string): string {
  return crypto.createHash('sha256').update(password, 'utf8').digest('hex').slice(0, 16);
}

export function verifyAdminPassword(candidate: string): boolean {
  const expected = getConfiguredAdminPassword();
  if (!expected || !candidate) return false;
  const salt = 'kova-static-salt-v1';
  const expectedHash = crypto.scryptSync(expected, salt, 32);
  const candidateHash = crypto.scryptSync(candidate, salt, 32);
  return crypto.timingSafeEqual(expectedHash, candidateHash);
}

function signPayload(payloadB64: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(payloadB64).digest('base64url');
}

export function createSessionToken(): string {
  const secret = getSessionSecret();
  const password = getConfiguredAdminPassword();
  if (!secret || !password) {
    throw new Error('ADMIN_PASSWORD and SESSION_SECRET must be configured.');
  }

  const payload = {
    role: 'admin',
    pwv: getPasswordVersion(password),
    exp: Date.now() + SESSION_TTL_MS,
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = signPayload(payloadB64, secret);
  return `${payloadB64}.${signature}`;
}

export function verifySessionToken(token: string | undefined): boolean {
  if (!token) return false;
  const secret = getSessionSecret();
  const expectedPassword = getConfiguredAdminPassword();
  if (!secret || !expectedPassword) return false;

  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sig] = parts;
  if (!payloadB64 || !sig) return false;

  const expectedSig = signPayload(payloadB64, secret);
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      role?: string;
      pwv?: string;
      exp?: number;
    };
    return (
      parsed.role === 'admin' &&
      parsed.pwv === getPasswordVersion(expectedPassword) &&
      typeof parsed.exp === 'number' &&
      parsed.exp > Date.now()
    );
  } catch {
    return false;
  }
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawVal);
    } catch {
      cookies[key] = rawVal;
    }
  }
  return cookies;
}

export function isAdminRequest(req: Request): boolean {
  const cookies = parseCookies(req.headers.cookie);
  return verifySessionToken(cookies[ADMIN_COOKIE_NAME]);
}

function getCookieOptions(req: Request): {
  httpOnly: boolean;
  sameSite: 'lax' | 'none';
  secure: boolean;
  path: string;
} {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  const isHttps = req.secure || forwardedProto.includes('https');
  return {
    httpOnly: true,
    sameSite: isHttps ? 'none' : 'lax',
    secure: isHttps,
    path: '/',
  };
}

export function setAdminSessionCookie(req: Request, res: Response): void {
  const token = createSessionToken();
  res.cookie(ADMIN_COOKIE_NAME, token, {
    ...getCookieOptions(req),
    maxAge: SESSION_TTL_MS,
  });
}

export function clearAdminSessionCookie(req: Request, res: Response): void {
  res.clearCookie(ADMIN_COOKIE_NAME, getCookieOptions(req));
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  if (!isAdminRequest(req)) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  next();
}
