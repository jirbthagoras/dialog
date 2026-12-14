import type { APIRoute } from 'astro';
import { isMdxCompileError } from '../../../lib/mdx-compiler';
import {
  ConflictError,
  ValidationError,
  deletePost,
  getPost,
  toPublicPost,
  updatePost,
  validatePostPayload,
} from '../../../lib/posts';

export const prerender = false;

/**
 * GET /api/posts/[id]
 * Public for published posts; drafts are only visible to a signed-in admin.
 */
export const GET: APIRoute = async ({ params, locals }) => {
  const post = getPost(params.id!);
  if (!post) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }
  if (post.status !== 'published' && !locals.isAdmin) {
    return Response.json({ error: 'Not found' }, { status: 404 });
  }
  return Response.json({ post: toPublicPost(post) });
};

/**
 * PUT /api/posts/[id]  (admin)
 * Body: partial post fields + rawMdx (kind cannot change).
 * 200 → { post } / 400 (validation or MDX error) / 404 / 409 (slug)
 */
export const PUT: APIRoute = async ({ params, request }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  try {
    const payload = validatePostPayload(body);
    const post = await updatePost(params.id!, payload);
    if (!post) {
      return Response.json({ error: 'Not found' }, { status: 404 });
    }
    return Response.json({ post: toPublicPost(post) });
  } catch (err) {
    if (err instanceof ValidationError) {
      return Response.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof ConflictError) {
      return Response.json({ error: err.message }, { status: 409 });
    }
    if (isMdxCompileError(err)) {
      return Response.json(
        { error: err.message, line: err.line, column: err.column },
        { status: 400 },
      );
    }
    throw err;
  }
};

/** DELETE /api/posts/[id]  (admin) → 204 / 404 */
export const DELETE: APIRoute = ({ params }) => {
  const ok = deletePost(params.id!);
  return ok
    ? new Response(null, { status: 204 })
    : Response.json({ error: 'Not found' }, { status: 404 });
};
