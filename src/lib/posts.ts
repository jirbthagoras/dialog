import { and, desc, eq, lt, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { db, posts } from '../db';
import type { NewPost, Post } from '../db/schema';
import { compileMdx } from './mdx-compiler';
import { normalizeTags, slugify } from './mdx-template';

/**
 * Posts service layer: payload validation, MDX compile-on-write, and
 * response shaping shared by all /api/posts endpoints.
 */

export const MAX_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB

/* ── Errors ────────────────────────────────────────────────────────────────── */

export class ValidationError extends Error {
  name = 'ValidationError';
}

export class ConflictError extends Error {
  name = 'ConflictError';
}

/* ── Payload validation ────────────────────────────────────────────────────── */

export interface PostPayload {
  kind: 'log' | 'blog';
  title?: string | null;
  slug?: string | null;
  summary?: string | null;
  rawMdx: string;
  tags: string[];
  status: 'draft' | 'published';
}

export type ValidatedPayload = Required<
  Pick<PostPayload, 'kind' | 'rawMdx' | 'tags' | 'status'>
> & { title: string | null; slug: string | null; summary: string | null };

/** Coerce + validate an untrusted JSON payload. Throws ValidationError. */
export function validatePostPayload(input: unknown): ValidatedPayload {
  if (typeof input !== 'object' || input === null) {
    throw new ValidationError('Body must be a JSON object');
  }
  const body = input as Record<string, unknown>;

  // kind
  if (body.kind !== 'log' && body.kind !== 'blog') {
    throw new ValidationError('Field "kind" must be "log" or "blog"');
  }
  const kind = body.kind;

  // rawMdx
  if (typeof body.rawMdx !== 'string' || body.rawMdx.trim().length === 0) {
    throw new ValidationError('Field "rawMdx" (non-empty string) is required');
  }
  const rawMdx = body.rawMdx;

  // title — required for blogs
  const rawTitle = typeof body.title === 'string' ? body.title.trim() : '';
  if (kind === 'blog' && !rawTitle) {
    throw new ValidationError('Field "title" is required for blog posts');
  }
  const title = rawTitle || null;

  // slug — required for blogs (auto-generated when missing)
  let slug: string | null = null;
  if (kind === 'blog') {
    const rawSlug = typeof body.slug === 'string' ? body.slug : '';
    slug = rawSlug ? slugify(rawSlug) : slugify(title!);
  }

  // summary
  const summary =
    typeof body.summary === 'string' && body.summary.trim()
      ? body.summary.trim()
      : null;

  // tags
  const tags = normalizeTags(body.tags);

  // status — defaults: log → published, blog → draft
  const rawStatus = typeof body.status === 'string' ? body.status.toLowerCase() : '';
  const status: 'draft' | 'published' =
    rawStatus === 'published' || rawStatus === 'draft'
      ? rawStatus
      : kind === 'log'
        ? 'published'
        : 'draft';

  return { kind, title, slug, summary, rawMdx, tags, status };
}

/* ── Slug collision check ─────────────────────────────────────────────────── */

async function assertSlugAvailable(
  slug: string,
  excludeId?: string,
): Promise<void> {
  const existing = db
    .select()
    .from(posts)
    .where(eq(posts.slug, slug))
    .get();
  if (existing && existing.id !== excludeId) {
    throw new ConflictError(`Slug "${slug}" is already in use`);
  }
}

/* ── Response shaping ──────────────────────────────────────────────────────── */

/** Strip internal fields (compiledCode) from a post for API responses. */
export type PublicPost = Omit<Post, 'compiledCode' | 'tags'> & { tags: string[] };

export function toPublicPost(post: Post): PublicPost {
  const { compiledCode: _compiled, ...rest } = post;
  return { ...rest, tags: JSON.parse(post.tags) as string[] };
}

/* ── CRUD ──────────────────────────────────────────────────────────────────── */

/** Insert a new post; compiles MDX (throws MdxCompileError/ValidationError/ConflictError). */
export async function createPost(payload: ValidatedPayload): Promise<Post> {
  const compiledCode = await compileMdx(payload.rawMdx);
  if (payload.slug) await assertSlugAvailable(payload.slug);

  const now = Date.now();
  const row: NewPost = {
    id: nanoid(10),
    kind: payload.kind,
    slug: payload.slug,
    title: payload.title,
    summary: payload.summary,
    rawMdx: payload.rawMdx,
    compiledCode,
    status: payload.status,
    tags: JSON.stringify(payload.tags),
    createdAt: now,
    updatedAt: now,
  };
  return db.insert(posts).values(row).returning().get()!;
}

/** Update an existing post; recompiles MDX. Throws on invalid MDX or slug conflict. */
export async function updatePost(
  id: string,
  payload: ValidatedPayload,
): Promise<Post | undefined> {
  const existing = db.select().from(posts).where(eq(posts.id, id)).get();
  if (!existing) return undefined;

  if (payload.kind !== existing.kind) {
    throw new ValidationError('Cannot change the "kind" of an existing post');
  }

  const compiledCode = await compileMdx(payload.rawMdx);
  if (payload.slug) await assertSlugAvailable(payload.slug, id);

  return db
    .update(posts)
    .set({
      title: payload.title,
      slug: payload.slug,
      summary: payload.summary,
      rawMdx: payload.rawMdx,
      compiledCode,
      status: payload.status,
      tags: JSON.stringify(payload.tags),
      updatedAt: Date.now(),
    })
    .where(eq(posts.id, id))
    .returning()
    .get();
}

/** Delete a post by id. Returns false when it did not exist. */
export function deletePost(id: string): boolean {
  const res = db.delete(posts).where(eq(posts.id, id)).run();
  return res.changes > 0;
}

export function getPost(id: string): Post | undefined {
  return db.select().from(posts).where(eq(posts.id, id)).get();
}

export function getPostBySlug(slug: string): Post | undefined {
  return db.select().from(posts).where(eq(posts.slug, slug)).get();
}

/* ── Listing ───────────────────────────────────────────────────────────────── */

export interface ListOptions {
  kind?: 'log' | 'blog';
  tag?: string;
  limit?: number;
  /** Cursor = createdAt of the last item from the previous page. */
  cursor?: number;
  /** When true, drafts are also returned (admin views). */
  includeDrafts?: boolean;
}

export interface ListResult {
  items: Post[];
  nextCursor: number | null;
}

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export function listPosts(options: ListOptions = {}): ListResult {
  const limit = Math.min(
    Math.max(1, options.limit ?? DEFAULT_LIMIT),
    MAX_LIMIT,
  );

  const conditions = [];
  if (!options.includeDrafts) {
    conditions.push(eq(posts.status, 'published'));
  }
  if (options.kind) conditions.push(eq(posts.kind, options.kind));
  if (options.tag) {
    conditions.push(sql`${posts.tags} LIKE ${`%"${options.tag}"%`}`);
  }
  if (options.cursor !== undefined) {
    conditions.push(lt(posts.createdAt, options.cursor));
  }

  const rows = db
    .select()
    .from(posts)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(posts.createdAt))
    .limit(limit)
    .all();

  const nextCursor =
    rows.length === limit && rows.length > 0
      ? rows[rows.length - 1]!.createdAt
      : null;

  return { items: rows, nextCursor };
}
