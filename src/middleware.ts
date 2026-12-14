import { defineMiddleware } from 'astro/middleware';
import { isAdminRequest } from './lib/auth';

/**
 * Stealth single-admin guard:
 *  - `/admin/*` (except /admin/login) → redirect to login when unauthenticated
 *  - `/admin/login` when already authenticated → redirect to /admin
 *  - Mutating `/api/*` (except /api/auth/login) → 401 JSON without a session
 *  - Public GETs remain completely open.
 */
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const PUBLIC_MUTATIONS = new Set(['/api/auth/login']);

export const onRequest = defineMiddleware(async (context, next) => {
  const { url, request } = context;
  const path = url.pathname;

  const isAdminRoute = path === '/admin' || path.startsWith('/admin/');
  const isApiMutation =
    path.startsWith('/api/') &&
    MUTATING_METHODS.has(request.method) &&
    !PUBLIC_MUTATIONS.has(path);

  // Resolve admin state for every request (cheap JWT verify) so that public
  // endpoints can surface drafts to a signed-in admin.
  const isAdmin = await isAdminRequest(request);
  context.locals.isAdmin = isAdmin;

  if (!isAdminRoute && !isApiMutation) {
    return next();
  }

  if (isAdminRoute) {
    if (path === '/admin/login') {
      // Already signed in? Straight to the dashboard.
      return isAdmin ? context.redirect('/admin') : next();
    }
    return isAdmin ? next() : context.redirect('/admin/login');
  }

  // Mutating API request without a valid session.
  if (!isAdmin) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return next();
});
