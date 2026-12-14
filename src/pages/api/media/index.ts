import type { APIRoute } from 'astro';
import { desc } from 'drizzle-orm';
import { db, media } from '../../../db';

export const prerender = false;

/**
 * GET /api/media  (admin — the middleware 401s unauthenticated mutations,
 * but this is a GET, so we guard explicitly here).
 * Returns uploaded media, newest first, for the Media Library + picker.
 */
export const GET: APIRoute = ({ locals }) => {
  if (!locals.isAdmin) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rows = db
    .select()
    .from(media)
    .orderBy(desc(media.createdAt))
    .limit(200)
    .all();

  return Response.json({
    items: rows.map((m) => ({
      id: m.id,
      url: `/uploads/${m.relativePath}`,
      filename: m.filename,
      relativePath: m.relativePath,
      mimeType: m.mimeType,
      sizeBytes: m.sizeBytes,
      width: m.width,
      height: m.height,
      altText: m.altText,
      createdAt: m.createdAt,
      markdown: `![${m.altText ?? ''}](/uploads/${m.relativePath})`,
    })),
  });
};
