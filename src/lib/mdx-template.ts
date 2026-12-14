import matter from 'gray-matter';

/**
 * Canonical starter `.mdx` template, frontmatter parser, and validator.
 * Used by `GET /api/template` (download) and `POST /api/posts/import` (upload).
 */

export const BLOG_TEMPLATE_FILENAME = 'blog-template.mdx';

export const BLOG_TEMPLATE = `---
title: "Your Blog Post Title"
slug: "your-blog-post-slug"
summary: "A concise one- or two-sentence summary for the feed card and RSS."
tags: ["homelab", "notes"]
status: "draft"
---

Write your introduction here using standard Markdown or MDX components.

## Section Heading

You can use built-in components like \`<Callout>\`:

<Callout title="Note" type="info">
  All custom components are pre-registered in the MDX runtime.
</Callout>

### Code Example

\`\`\`ts
export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}
\`\`\`

### Images

Upload images via the Media Manager and paste their \`/uploads/...\` path:

<ImageFigure alt="Architecture diagram" caption="Homelab container layout" src="/uploads/2026/12/example.webp"/>
`;

/* ────────────────────────────────────────────────────────────────────────── */

export type PostStatus = 'draft' | 'published';

export interface ParsedFrontmatter {
  title: string;
  slug: string;
  summary?: string;
  tags: string[];
  status: PostStatus;
}

export interface ParsedMdxFile {
  frontmatter: ParsedFrontmatter;
  /** Frontmatter-free MDX body — this is what gets compiled. */
  body: string;
}

export interface FrontmatterError extends Error {
  name: 'FrontmatterError';
}

export function isFrontmatterError(err: unknown): err is FrontmatterError {
  return err instanceof Error && err.name === 'FrontmatterError';
}

function frontmatterError(message: string): FrontmatterError {
  return Object.assign(new Error(message), { name: 'FrontmatterError' as const });
}

/* ────────────────────────────────────────────────────────────────────────── */

/**
 * Convert an arbitrary string to a URL-safe slug.
 * Strips diacritics, lowercases, replaces non-alphanumeric runs with `-`.
 */
export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip combining diacritics
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'untitled';
}

/** Normalize a tag list: lowercase, trim, dedupe, drop empties. */
export function normalizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  for (const t of tags) {
    if (typeof t !== 'string') continue;
    const clean = t.trim().toLowerCase().replace(/^#/, '');
    if (clean) seen.add(clean);
  }
  return [...seen];
}

/* ────────────────────────────────────────────────────────────────────────── */

/**
 * Parse an uploaded `.mdx` file: extract + validate YAML frontmatter,
 * return the frontmatter-free body.
 *
 * @param rawFileContent Full file text, including frontmatter.
 * @param fallbackTitle Used when `title` is missing (defaults to the filename).
 */
export function parseMdxFile(
  rawFileContent: string,
  fallbackTitle = 'untitled',
): ParsedMdxFile {
  let parsed: matter.GrayMatterFile<string>;
  try {
    parsed = matter(rawFileContent);
  } catch (err) {
    throw frontmatterError(
      `Invalid YAML frontmatter: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const data = parsed.data as Record<string, unknown>;
  const title =
    typeof data.title === 'string' && data.title.trim()
      ? data.title.trim()
      : fallbackTitle;

  const rawSlug = typeof data.slug === 'string' ? data.slug.trim() : '';
  const slug = rawSlug ? slugify(rawSlug) : slugify(title);

  const summary =
    typeof data.summary === 'string' && data.summary.trim()
      ? data.summary.trim()
      : undefined;

  const tags = normalizeTags(data.tags);

  const rawStatus = typeof data.status === 'string' ? data.status.toLowerCase() : '';
  const status: PostStatus =
    rawStatus === 'published' ? 'published' : rawStatus === 'draft' || rawStatus === '' ? 'draft' : (() => {
      throw frontmatterError(
        `Invalid status "${data.status}". Must be "draft" or "published".`,
      );
    })();

  return {
    frontmatter: { title, slug, summary, tags, status },
    body: parsed.content.trim(),
  };
}
