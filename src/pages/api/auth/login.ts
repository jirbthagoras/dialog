import type { APIRoute } from 'astro';
import {
  RateLimited,
  checkRateLimit,
  clearFailures,
  createSessionToken,
  hasUsableHash,
  recordFailure,
  sessionSetCookie,
  shouldSecureCookie,
  verifyAdminPassword,
} from '../../../lib/auth';

export const prerender = false;

/**
 * POST /api/auth/login
 * Body: { password: string }
 * 200 → Set-Cookie + { ok: true }
 * 401 → { error: "Invalid password" }
 * 429 → { error, retryAfter } (max 5 failures / 15 min per IP)
 */
export const POST: APIRoute = async ({ request, clientAddress, url }) => {
  // Fail fast (and loudly) when the deployment is misconfigured.
  if (!hasUsableHash()) {
    return Response.json(
      { error: 'Server auth is not configured (ADMIN_PASSWORD_HASH missing or invalid)' },
      { status: 500 },
    );
  }

  const ip = clientAddress ?? 'unknown';

  try {
    checkRateLimit(ip);
  } catch (err) {
    if (err instanceof RateLimited) {
      return Response.json(
        { error: err.message, retryAfter: err.retryAfterSeconds },
        {
          status: 429,
          headers: { 'Retry-After': String(err.retryAfterSeconds) },
        },
      );
    }
    throw err;
  }

  const contentType = request.headers.get('content-type') ?? '';

  let body: { password?: unknown };
  try {
    if (contentType.includes('application/json')) {
      body = await request.json();
    } else {
      // Progressive-enhancement path: plain HTML form submission.
      const form = await request.formData();
      body = { password: form.get('password') };
    }
  } catch {
    return Response.json({ error: 'Invalid request body' }, { status: 400 });
  }

  if (typeof body.password !== 'string' || body.password.length === 0) {
    return Response.json(
      { error: 'Field "password" is required' },
      { status: 400 },
    );
  }

  const valid = await verifyAdminPassword(body.password);
  const isFormPost = !contentType.includes('application/json');

  if (!valid) {
    recordFailure(ip);
    if (isFormPost) {
      return new Response(null, {
        status: 303,
        headers: { Location: '/admin/login?error=1' },
      });
    }
    return Response.json({ error: 'Invalid password' }, { status: 401 });
  }

  clearFailures(ip);
  const token = await createSessionToken();
  const secure = shouldSecureCookie(request, url);

  if (isFormPost) {
    return new Response(null, {
      status: 303,
      headers: {
        Location: '/admin',
        'Set-Cookie': sessionSetCookie(token, secure),
      },
    });
  }

  return Response.json(
    { ok: true },
    {
      status: 200,
      headers: { 'Set-Cookie': sessionSetCookie(token, secure) },
    },
  );
};
