import type { APIRoute } from 'astro';
import { deleteUpload } from '../../../lib/storage';

export const prerender = false;

/** DELETE /api/media/[id]  (admin) → 204 / 404 */
export const DELETE: APIRoute = async ({ params }) => {
  const removed = await deleteUpload(params.id!);
  return removed
    ? new Response(null, { status: 204 })
    : Response.json({ error: 'Not found' }, { status: 404 });
};
