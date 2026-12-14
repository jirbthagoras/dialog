import type { APIRoute } from 'astro';
import { sessionClearCookie } from '../../../lib/auth';

export const prerender = false;

/**
 * POST /api/auth/logout
 * Admin-only (middleware enforces). Clears the session cookie.
 */
export const POST: APIRoute = () => {
  return Response.json(
    { ok: true },
    {
      status: 200,
      headers: { 'Set-Cookie': sessionClearCookie() },
    },
  );
};
