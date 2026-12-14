import type { APIRoute } from 'astro';
import { compileMdx, isMdxCompileError } from '../../lib/mdx-compiler';

export const prerender = false;

/**
 * POST /api/preview
 * Body: { rawMdx: string }
 * 200 → { compiledCode: string }
 * 400 → { error: string, line?: number, column?: number }
 *
 * NOTE (Phase 2): temporarily unauthenticated. Phase 3 middleware will guard
 * all mutating /api/* routes by path, so no change is needed here.
 */
export const POST: APIRoute = async ({ request }) => {
  let body: { rawMdx?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const rawMdx = body?.rawMdx;
  if (typeof rawMdx !== 'string' || rawMdx.length === 0) {
    return Response.json(
      { error: 'Field "rawMdx" (non-empty string) is required' },
      { status: 400 },
    );
  }

  try {
    const compiledCode = await compileMdx(rawMdx);
    return Response.json({ compiledCode }, { status: 200 });
  } catch (err) {
    if (isMdxCompileError(err)) {
      return Response.json(
        { error: err.message, line: err.line, column: err.column },
        { status: 400 },
      );
    }
    throw err;
  }
};
