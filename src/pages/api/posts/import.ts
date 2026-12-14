import type { APIRoute } from 'astro';
import { isMdxCompileError } from '../../../lib/mdx-compiler';
import { isFrontmatterError, parseMdxFile } from '../../../lib/mdx-template';
import {
  MAX_IMPORT_BYTES,
  ConflictError,
  ValidationError,
  createPost,
  toPublicPost,
  type ValidatedPayload,
} from '../../../lib/posts';

export const prerender = false;

/**
 * POST /api/posts/import  (admin)
 *
 * Accepts either:
 *   - multipart/form-data with `file` (.mdx / .md, ≤ 2 MB)
 *   - JSON { rawFileContent: string, overrideStatus?: 'draft' | 'published' }
 *
 * Parses YAML frontmatter, compiles the body, and creates a blog post.
 * 201 → { post } / 400 (frontmatter or MDX error) / 409 (slug in use)
 */
export const POST: APIRoute = async ({ request }) => {
  const contentType = request.headers.get('content-type') ?? '';

  let rawFileContent: string;
  let overrideStatus: 'draft' | 'published' | undefined;
  let fallbackTitle = 'untitled';

  try {
    if (contentType.startsWith('multipart/form-data')) {
      const form = await request.formData();
      const file = form.get('file');

      if (!(file instanceof File)) {
        return Response.json({ error: 'Field "file" is required' }, { status: 400 });
      }
      if (file.size > MAX_IMPORT_BYTES) {
        return Response.json(
          { error: `File exceeds the 2 MB limit (${(file.size / 1024 / 1024).toFixed(1)} MB)` },
          { status: 400 },
        );
      }
      if (!/\.mdx?$/i.test(file.name)) {
        return Response.json(
          { error: 'Only .mdx or .md files can be imported' },
          { status: 400 },
        );
      }

      rawFileContent = await file.text();
      fallbackTitle = file.name.replace(/\.mdx?$/i, '') || 'untitled';

      const override = form.get('overrideStatus');
      if (override === 'draft' || override === 'published') {
        overrideStatus = override;
      }
    } else {
      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
      }
      const b = body as Record<string, unknown>;
      if (typeof b.rawFileContent !== 'string' || b.rawFileContent.trim() === '') {
        return Response.json(
          { error: 'Field "rawFileContent" (non-empty string) is required' },
          { status: 400 },
        );
      }
      if (b.rawFileContent.length > MAX_IMPORT_BYTES) {
        return Response.json({ error: 'Content exceeds the 2 MB limit' }, { status: 400 });
      }
      rawFileContent = b.rawFileContent;
      if (b.overrideStatus === 'draft' || b.overrideStatus === 'published') {
        overrideStatus = b.overrideStatus;
      }
    }
  } catch {
    return Response.json({ error: 'Could not read request body' }, { status: 400 });
  }

  try {
    const { frontmatter, body } = parseMdxFile(rawFileContent, fallbackTitle);

    const payload: ValidatedPayload = {
      kind: 'blog',
      title: frontmatter.title,
      slug: frontmatter.slug,
      summary: frontmatter.summary ?? null,
      rawMdx: body,
      tags: frontmatter.tags,
      status: overrideStatus ?? frontmatter.status,
    };

    const post = await createPost(payload);
    return Response.json({ post: toPublicPost(post) }, { status: 201 });
  } catch (err) {
    if (isFrontmatterError(err)) {
      return Response.json({ error: err.message }, { status: 400 });
    }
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
