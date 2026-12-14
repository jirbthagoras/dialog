import type { APIRoute } from 'astro';
import { isMdxCompileError } from '../../../lib/mdx-compiler';
import {
  ConflictError,
  ValidationError,
  createPost,
  listPosts,
  toPublicPost,
  validatePostPayload,
} from '../../../lib/posts';

export const prerender = false;

/**
 * GET /api/posts?kind=&tag=&limit=&cursor=
 * Public. Returns published posts only (drafts when the admin is signed in).
 */
export const GET: APIRoute = async ({ url, locals }) => {
  const kindParam = url.searchParams.get('kind');
  const kind = kindParam === 'log' || kindParam === 'blog' ? kindParam : undefined;

  const tagParam = url.searchParams.get('tag');
  const tag = tagParam ? tagParam.trim().toLowerCase().replace(/^#/, '') : undefined;

  const limitParam = Number(url.searchParams.get('limit'));
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : undefined;

  const cursorParam = Number(url.searchParams.get('cursor'));
  const cursor =
    url.searchParams.get('cursor') !== null && Number.isFinite(cursorParam)
      ? cursorParam
      : undefined;

  const { items, nextCursor } = listPosts({
    kind,
    tag,
    limit,
    cursor,
    includeDrafts: locals.isAdmin,
  });

  return Response.json({
    items: items.map(toPublicPost),
    nextCursor,
  });
};

/**
 * POST /api/posts  (admin)
 * Body: { kind, title?, slug?, summary?, rawMdx, tags?, status? }
 * 201 → { post }
 * 400 → { error, line?, column? }  (validation or MDX compile error)
 * 409 → { error }                  (slug already in use)
 */
export const POST: APIRoute = async ({ request }) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  try {
    const payload = validatePostPayload(body);
    const post = await createPost(payload);
    return Response.json({ post: toPublicPost(post) }, { status: 201 });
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
