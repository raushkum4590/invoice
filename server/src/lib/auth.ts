import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import { env } from '../config/env.js';

/**
 * Single-owner auth with a stateless, HMAC-signed session cookie (no session store,
 * so it works on serverless). Rotating SESSION_SECRET signs everyone out.
 */
const COOKIE = 'inv_session';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production' || Boolean(process.env.VERCEL),
  sameSite: 'lax',
  path: '/',
};

/** Constant-time string compare (hashing first makes lengths equal). */
function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
}

function sign(payload: string): string {
  return createHmac('sha256', env.SESSION_SECRET).update(payload).digest('base64url');
}

function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return undefined;
}

export function checkCredentials(email: string, password: string): boolean {
  // Evaluate both so timing doesn't reveal which one was wrong.
  const emailOk = safeEqual(email.trim().toLowerCase(), env.AUTH_EMAIL);
  const passwordOk = safeEqual(password, env.AUTH_PASSWORD);
  return emailOk && passwordOk;
}

export function issueSession(res: Response): void {
  const payload = Buffer.from(JSON.stringify({ sub: env.AUTH_EMAIL, exp: Date.now() + MAX_AGE_MS })).toString('base64url');
  res.cookie(COOKIE, `${payload}.${sign(payload)}`, { ...cookieOptions, maxAge: MAX_AGE_MS });
}

export function clearSession(res: Response): void {
  res.clearCookie(COOKIE, cookieOptions);
}

/** The signed-in email, or null if the cookie is missing, tampered with or expired. */
export function sessionUser(req: Request): string | null {
  const raw = readCookie(req, COOKIE);
  if (!raw) return null;
  const [payload, sig] = raw.split('.');
  if (!payload || !sig || !safeEqual(sig, sign(payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { sub?: unknown; exp?: unknown };
    if (typeof data.exp !== 'number' || data.exp < Date.now()) return null;
    // Changing AUTH_EMAIL also invalidates existing sessions.
    return data.sub === env.AUTH_EMAIL ? data.sub : null;
  } catch {
    return null;
  }
}

export const requireAuth: RequestHandler = (req, res, next) => {
  if (sessionUser(req)) return next();
  res.status(401).json({ error: 'Not signed in' });
};

/**
 * Basic brute-force brake: 10 failed sign-ins per IP per 15 minutes. It lives in memory,
 * so on Vercel each function instance keeps its own count. The long password does most of the work.
 */
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILURES = 10;
const failures = new Map<string, { count: number; resetAt: number }>();

export function isLoginLimited(key: string): boolean {
  const entry = failures.get(key);
  if (!entry) return false;
  if (entry.resetAt < Date.now()) {
    failures.delete(key);
    return false;
  }
  return entry.count >= MAX_FAILURES;
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  const entry = failures.get(key);
  if (!entry || entry.resetAt < now) failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
  else entry.count++;
}

export function clearLoginFailures(key: string): void {
  failures.delete(key);
}
