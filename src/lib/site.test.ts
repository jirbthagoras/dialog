import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { publicOrigin } from './site';

const req = (headers: Record<string, string> = {}) =>
  new Request('http://internal:6767/rss.xml', { headers });
const url = new URL('http://internal:6767/rss.xml');

const withEnv = (value: string | undefined, fn: () => void) => {
  const prev = process.env.PUBLIC_ORIGIN;
  if (value === undefined) delete process.env.PUBLIC_ORIGIN;
  else process.env.PUBLIC_ORIGIN = value;
  try {
    fn();
  } finally {
    if (prev === undefined) delete process.env.PUBLIC_ORIGIN;
    else process.env.PUBLIC_ORIGIN = prev;
  }
};

describe('publicOrigin', () => {
  it('prefers the PUBLIC_ORIGIN env override', () => {
    withEnv('https://dialog.example.com', () =>
      assert.equal(
        publicOrigin(req({ 'x-forwarded-host': 'other.example' }), url),
        'https://dialog.example.com',
      ),
    );
  });

  it('strips a trailing slash from PUBLIC_ORIGIN', () => {
    withEnv('https://dialog.example.com/', () =>
      assert.equal(publicOrigin(req(), url), 'https://dialog.example.com'),
    );
  });

  it('uses X-Forwarded-Proto + X-Forwarded-Host (Cloudflare)', () => {
    withEnv(undefined, () =>
      assert.equal(
        publicOrigin(
          req({
            'x-forwarded-proto': 'https',
            'x-forwarded-host': 'dialog.talularp.my.id',
          }),
          url,
        ),
        'https://dialog.talularp.my.id',
      ),
    );
  });

  it('handles comma-separated X-Forwarded-Proto', () => {
    withEnv(undefined, () =>
      assert.equal(
        publicOrigin(
          req({
            'x-forwarded-proto': 'https, http',
            'x-forwarded-host': 'dialog.example.com',
          }),
          url,
        ),
        'https://dialog.example.com',
      ),
    );
  });

  it('falls back to the Host header with forwarded proto', () => {
    withEnv(undefined, () =>
      assert.equal(
        publicOrigin(
          req({ host: 'dialog.example.com', 'x-forwarded-proto': 'https' }),
          url,
        ),
        'https://dialog.example.com',
      ),
    );
  });

  it('falls back to the request URL origin (local dev)', () => {
    withEnv(undefined, () => assert.equal(publicOrigin(req(), url), 'http://internal:6767'));
  });
});
