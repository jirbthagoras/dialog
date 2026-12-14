import type { APIRoute } from 'astro';
import { sessionClearCookie, shouldSecureCookie } from '../../../lib/auth';

export const prerender = false;

/**
 * POST /api/auth/logout
 * Admin-only (middleware enforces). Clears the session cookie.
 */
export const POST: APIRoute = ({ request, url }) => {
  return Response.json(
    { ok: true },
    {
      status: 200,
      headers: { 'Set-Cookie': sessionClearCookie(shouldSecureCookie(request, url)) },
    },
  );
};
