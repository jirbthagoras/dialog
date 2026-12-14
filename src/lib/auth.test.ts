import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// Provide env BEFORE importing the auth module.
process.env.SESSION_SECRET = 'a'.repeat(64);
process.env.ADMIN_PASSWORD_HASH =
  '$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$8nFh1WZ1x7J0y2x1y2x1y2x1y2x1y2x1y2x1y2x1y2x';

const {
  createSessionToken,
  verifySessionToken,
  isAdminRequest,
  sessionSetCookie,
  sessionClearCookie,
  shouldSecureCookie,
  checkRateLimit,
  recordFailure,
  clearFailures,
  RateLimited,
} = await import('./auth');

const { validatePostPayload, ValidationError } = await import('./posts');

describe('session tokens', () => {
  it('round-trips a valid token', async () => {
    const token = await createSessionToken();
    assert.equal(await verifySessionToken(token), true);
  });

  it('rejects a tampered token', async () => {
    const token = await createSessionToken();
    const tampered = token.slice(0, -3) + 'xyz';
    assert.equal(await verifySessionToken(tampered), false);
  });

  it('rejects garbage', async () => {
    assert.equal(await verifySessionToken('not.a.jwt'), false);
  });

  it('detects the cookie on a request', async () => {
    const token = await createSessionToken();
    const req = new Request('http://x/', {
      headers: { cookie: `dialog_session=${token}` },
    });
    assert.equal(await isAdminRequest(req), true);
  });

  it('returns false without a cookie', async () => {
    assert.equal(await isAdminRequest(new Request('http://x/')), false);
  });
});

describe('cookie headers', () => {
  it('sets HttpOnly + SameSite + Max-Age', () => {
    const c = sessionSetCookie('tok', false);
    assert.match(c, /HttpOnly/);
    assert.match(c, /SameSite=Lax/);
    assert.match(c, /Max-Age=2592000/);
    assert.doesNotMatch(c, /Secure/);
  });

  it('adds Secure when requested', () => {
    assert.match(sessionSetCookie('tok', true), /Secure/);
  });

  it('clears with Max-Age=0', () => {
    assert.match(sessionClearCookie(), /Max-Age=0/);
  });

  it('clear cookie mirrors the Secure flag', () => {
    assert.match(sessionClearCookie(true), /Max-Age=0; Secure/);
    assert.doesNotMatch(sessionClearCookie(false), /Secure/);
  });
});

describe('shouldSecureCookie', () => {
  const req = (headers: Record<string, string> = {}) =>
    new Request('http://internal:6767/api/auth/login', { headers });
  const httpUrl = new URL('http://internal:6767/api/auth/login');
  const httpsUrl = new URL('https://blog.example/api/auth/login');

  const withEnv = (value: string | undefined, fn: () => void) => {
    const prev = process.env.COOKIE_SECURE;
    if (value === undefined) delete process.env.COOKIE_SECURE;
    else process.env.COOKIE_SECURE = value;
    try {
      fn();
    } finally {
      if (prev === undefined) delete process.env.COOKIE_SECURE;
      else process.env.COOKIE_SECURE = prev;
    }
  };

  it('honours COOKIE_SECURE=true even over plain http (tunnel)', () => {
    withEnv('true', () => assert.equal(shouldSecureCookie(req(), httpUrl), true));
  });

  it('honours COOKIE_SECURE=false even over https', () => {
    withEnv('false', () => assert.equal(shouldSecureCookie(req(), httpsUrl), false));
  });

  it('auto-detects https via X-Forwarded-Proto', () => {
    withEnv(undefined, () =>
      assert.equal(
        shouldSecureCookie(req({ 'x-forwarded-proto': 'https' }), httpUrl),
        true,
      ),
    );
  });

  it('handles a comma-separated X-Forwarded-Proto', () => {
    withEnv(undefined, () =>
      assert.equal(
        shouldSecureCookie(req({ 'x-forwarded-proto': 'https, http' }), httpUrl),
        true,
      ),
    );
  });

  it('falls back to the request URL protocol', () => {
    withEnv(undefined, () => {
      assert.equal(shouldSecureCookie(req(), httpsUrl), true);
      assert.equal(shouldSecureCookie(req(), httpUrl), false);
    });
  });
});

describe('rate limiter', () => {
  const ip = 'test-ip';

  beforeEach(() => clearFailures(ip));

  it('allows up to 5 failures, then blocks', () => {
    for (let i = 0; i < 5; i++) {
      checkRateLimit(ip);
      recordFailure(ip);
    }
    assert.throws(() => checkRateLimit(ip), (e: Error) => e instanceof RateLimited);
  });

  it('clears after a successful login', () => {
    recordFailure(ip);
    clearFailures(ip);
    assert.doesNotThrow(() => checkRateLimit(ip));
  });
});

describe('validatePostPayload', () => {
  it('log defaults to published with no title', () => {
    const p = validatePostPayload({ kind: 'log', rawMdx: 'hi' });
    assert.equal(p.status, 'published');
    assert.equal(p.title, null);
    assert.equal(p.slug, null);
  });

  it('blog defaults to draft and auto-slugs', () => {
    const p = validatePostPayload({ kind: 'blog', title: 'Hello World', rawMdx: 'x' });
    assert.equal(p.status, 'draft');
    assert.equal(p.slug, 'hello-world');
  });

  it('normalizes tags', () => {
    const p = validatePostPayload({
      kind: 'log',
      rawMdx: 'x',
      tags: ['Homelab', '#Homelab', ' ASTRO '],
    });
    assert.deepEqual(p.tags, ['homelab', 'astro']);
  });

  it('requires a title for blogs', () => {
    assert.throws(
      () => validatePostPayload({ kind: 'blog', rawMdx: 'x' }),
      (e: Error) => e instanceof ValidationError,
    );
  });

  it('rejects empty rawMdx', () => {
    assert.throws(
      () => validatePostPayload({ kind: 'log', rawMdx: '   ' }),
      (e: Error) => e instanceof ValidationError,
    );
  });

  it('rejects an invalid kind', () => {
    assert.throws(
      () => validatePostPayload({ kind: 'poem', rawMdx: 'x' }),
      (e: Error) => e instanceof ValidationError,
    );
  });

  it('honours an explicit status', () => {
    const p = validatePostPayload({ kind: 'log', rawMdx: 'x', status: 'draft' });
    assert.equal(p.status, 'draft');
  });
});
