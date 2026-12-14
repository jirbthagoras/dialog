import type { APIRoute } from 'astro';
import {
  ALLOWED_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  saveUpload,
} from '../../lib/storage';

export const prerender = false;

/**
 * POST /api/upload
 * multipart/form-data: file (required), alt (optional)
 * 201 → { id, url, markdown, width, height }
 * 400 → { error }
 *
 * NOTE (Phase 2): temporarily unauthenticated. Phase 3 middleware will guard
 * all mutating /api/* routes by path, so no change is needed here.
 */
export const POST: APIRoute = async ({ request }) => {
  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.startsWith('multipart/form-data')) {
    return Response.json(
      { error: 'Expected multipart/form-data' },
      { status: 400 },
    );
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: 'Could not parse form data' }, { status: 400 });
  }

  const file = form.get('file');
  const alt = form.get('alt');

  if (!(file instanceof File)) {
    return Response.json({ error: 'Field "file" is required' }, { status: 400 });
  }
  if (!ALLOWED_MIME_TYPES.has(file.type)) {
    return Response.json(
      {
        error: `Unsupported image type "${file.type}". Allowed: ${[...ALLOWED_MIME_TYPES].join(', ')}`,
      },
      { status: 400 },
    );
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return Response.json(
      { error: `File exceeds the 15 MB limit (${(file.size / 1024 / 1024).toFixed(1)} MB)` },
      { status: 400 },
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await saveUpload(
      buffer,
      file.type,
      typeof alt === 'string' && alt.trim() ? alt.trim() : undefined,
    );
    return Response.json(saved, { status: 201 });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : 'Upload failed' },
      { status: 400 },
    );
  }
};
