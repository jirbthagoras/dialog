import type { APIRoute } from 'astro';
import { resolveUpload, streamUpload } from '../../lib/storage';

export const prerender = false;

/**
 * GET /uploads/[...path]
 * Streams a file from DATA_DIR/uploads with directory-traversal protection.
 * Public and aggressively cacheable (uploads are immutable — a new upload
 * always gets a new nanoid filename).
 */
export const GET: APIRoute = async ({ params }) => {
  const urlPath = params.path ?? '';
  const resolved = await resolveUpload(urlPath);

  if (!resolved) {
    return new Response('Not found', { status: 404 });
  }

  return new Response(streamUpload(resolved.absolutePath), {
    status: 200,
    headers: {
      'Content-Type': resolved.mimeType,
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
};
