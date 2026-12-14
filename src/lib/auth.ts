import { SignJWT, jwtVerify } from 'jose';
import { verify as verifyArgon2 } from '@node-rs/argon2';
import bcrypt from 'bcryptjs';
import { optionalEnv, requireEnv } from './env';

/**
 * Stealth single-admin authentication:
 *  - Password verified against ADMIN_PASSWORD_HASH (argon2id or bcrypt,
 *    auto-detected by hash prefix; fail-closed on unknown/missing hash).
 *  - Signed HTTP-only session cookie (HS256 JWT via jose, 30-day expiry).
 *  - In-memory per-IP rate limiter on failed login attempts.
 */

export const SESSION_COOKIE = 'dialog_session';
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

/* ── Password verification ─────────────────────────────────────────────────── */

export function adminPasswordHash(): string | undefined {
  return optionalEnv('ADMIN_PASSWORD_HASH');
}

/** True when the password matches ADMIN_PASSWORD_HASH (or the hash is unusable-false). */
export async function verifyAdminPassword(password: string): Promise<boolean> {
  const hash = adminPasswordHash();
  if (!hash) return false;

  try {
    if (hash.startsWith('$argon2')) {
      return await verifyArgon2(hash, password);
    }
    if (/^\$2[aby]\$/.test(hash)) {
      return bcrypt.compare(password, hash);
    }
  } catch {
    return false;
  }
  // Unknown hash format — fail closed.
  console.warn(
    '[dialog] ADMIN_PASSWORD_HASH has an unrecognized format. Logins disabled.',
  );
  return false;
}

export function hasUsableHash(): boolean {
  const hash = adminPasswordHash();
  if (!hash) return false;
  return hash.startsWith('$argon2') || /^\$2[aby]\$/.test(hash);
}

/* ── Session tokens ────────────────────────────────────────────────────────── */

function secretKey(): Uint8Array {
  return new TextEncoder().encode(requireEnv('SESSION_SECRET'));
}

/** Sign a fresh admin session token. */
export async function createSessionToken(): Promise<string> {
  return new SignJWT({ sub: 'admin' })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

/** Verify a session token. Returns true only for a valid, unexpired admin JWT. */
export async function verifySessionToken(token: string): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, secretKey());
    return payload.sub === 'admin';
  } catch {
    return false;
  }
}

/** True when the request carries a valid signed session cookie. */
export async function isAdminRequest(request: Request): Promise<boolean> {
  const cookie = request.headers.get('cookie') ?? '';
  const match = cookie
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  if (!match) return false;
  const token = match.slice(SESSION_COOKIE.length + 1);
  if (!token) return false;
  return verifySessionToken(token);
}

/** Build the Set-Cookie header for a fresh login. */
export function sessionSetCookie(token: string, secure: boolean): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_TTL_SECONDS}${secure ? '; Secure' : ''}`;
}

/**
 * Decide whether the session cookie should carry `Secure`.
 *
 * Behind a TLS-terminating proxy (e.g. Cloudflare Tunnel) the app sees plain
 * HTTP, so `url.protocol` alone is wrong. Resolution order:
 *   1. COOKIE_SECURE env override (explicit "true"/"false")
 *   2. X-Forwarded-Proto header from the proxy
 *   3. the request URL protocol
 */
export function shouldSecureCookie(request: Request, url: URL): boolean {
  const override = optionalEnv('COOKIE_SECURE');
  if (override !== undefined) {
    return override === 'true' || override === '1';
  }
  const forwarded = request.headers.get('x-forwarded-proto');
  if (forwarded) return forwarded.split(',')[0]!.trim() === 'https';
  return url.protocol === 'https:';
}

/** Build the Set-Cookie header that clears the session. */
export function sessionClearCookie(secure = false): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure ? '; Secure' : ''}`;
}

/* ── In-memory rate limiter ────────────────────────────────────────────────── */

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

interface FailRecord {
  failures: number;
  windowStart: number;
}

const failuresByIp = new Map<string, FailRecord>();

export class RateLimited extends Error {
  name = 'RateLimited';
  readonly retryAfterSeconds: number;

  constructor(record: FailRecord) {
    const elapsed = Date.now() - record.windowStart;
    super('Too many failed login attempts. Try again later.');
    this.retryAfterSeconds = Math.max(
      1,
      Math.ceil((WINDOW_MS - elapsed) / 1000),
    );
  }
}

/** Throw RateLimited when the IP has exhausted its login attempts. */
export function checkRateLimit(ip: string): void {
  const now = Date.now();
  const record = failuresByIp.get(ip);
  if (!record) return;
  if (now - record.windowStart > WINDOW_MS) {
    failuresByIp.delete(ip);
    return;
  }
  if (record.failures >= MAX_FAILURES) throw new RateLimited(record);
}

/** Record a failed attempt (starts a fresh window when needed). */
export function recordFailure(ip: string): void {
  const now = Date.now();
  const record = failuresByIp.get(ip);
  if (!record || now - record.windowStart > WINDOW_MS) {
    failuresByIp.set(ip, { failures: 1, windowStart: now });
    return;
  }
  record.failures += 1;
}

/** Successful login clears the IP's failure history. */
export function clearFailures(ip: string): void {
  failuresByIp.delete(ip);
}

/* ── Hash generation helpers (CLI use) ────────────────────────────────────── */

/** Generate an argon2id hash for a password (for .env setup). */
export async function hashPasswordArgon2(password: string): Promise<string> {
  const { hash } = await import('@node-rs/argon2');
  return hash(password);
}

/** Generate a bcrypt hash for a password (for .env setup). */
export function hashPasswordBcrypt(password: string): string {
  return bcrypt.hashSync(password, 10);
}
