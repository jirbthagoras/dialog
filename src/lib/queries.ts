import { and, desc, eq, sql } from 'drizzle-orm';
import { db, posts } from '../db';
import type { Post } from '../db/schema';
import { listPosts } from './posts';

/**
 * Public reader queries. Drafts are never returned by these helpers —
 * they exist solely for the public-facing SSR pages.
 */

export interface StreamFilters {
  kind?: 'log' | 'blog';
  tag?: string;
  limit?: number;
  cursor?: number;
}

export function getStream(
  filters: StreamFilters = {},
  includeDrafts = false,
): {
  items: Post[];
  nextCursor: number | null;
  total: number;
} {
  const { items, nextCursor } = listPosts({
    kind: filters.kind,
    tag: filters.tag,
    limit: filters.limit ?? 30,
    cursor: filters.cursor,
    includeDrafts,
  });
  return { items, nextCursor, total: items.length };
}

/** Count of published posts matching a filter (used by the pills). */
export function countPublished(kind?: 'log' | 'blog'): number {
  const conditions = [eq(posts.status, 'published')];
  if (kind) conditions.push(eq(posts.kind, kind));
  const row = db
    .select({ c: sql<number>`count(*)` })
    .from(posts)
    .where(and(...conditions))
    .get();
  return row?.c ?? 0;
}

export interface TagCount {
  tag: string;
  count: number;
}

/** All tags on published posts with counts, sorted by count desc. */
export function getTagCounts(): TagCount[] {
  const rows = db
    .select({ tags: posts.tags })
    .from(posts)
    .where(eq(posts.status, 'published'))
    .all();

  const counts = new Map<string, number>();
  for (const row of rows) {
    try {
      const tags = JSON.parse(row.tags) as string[];
      for (const t of tags) counts.set(t, (counts.get(t) ?? 0) + 1);
    } catch {
      // ignore malformed
    }
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export interface ArchiveGroup {
  label: string;
  year: number;
  month: number;
  count: number;
}

/** Archive groups (year · month) with published-post counts, newest first. */
export function getArchive(): ArchiveGroup[] {
  const rows = db
    .select({ createdAt: posts.createdAt })
    .from(posts)
    .where(eq(posts.status, 'published'))
    .orderBy(desc(posts.createdAt))
    .all();

  const groups = new Map<string, ArchiveGroup>();
  for (const { createdAt } of rows) {
    const d = new Date(createdAt);
    const year = d.getFullYear();
    const month = d.getMonth() + 1;
    const key = `${year}-${month}`;
    const existing = groups.get(key);
    if (existing) {
      existing.count += 1;
    } else {
      groups.set(key, {
        label: d.toLocaleDateString('en-US', { year: 'numeric', month: 'long' }),
        year,
        month,
        count: 1,
      });
    }
  }
  return [...groups.values()];
}

/** Fetch a published essay by slug. */
export function getPublishedEssay(slug: string): Post | undefined {
  return db
    .select()
    .from(posts)
    .where(and(eq(posts.slug, slug), eq(posts.status, 'published')))
    .get();
}

/** Fetch any essay (including drafts) by slug — admin previews only. */
export function getAnyEssayBySlug(slug: string): Post | undefined {
  return db
    .select()
    .from(posts)
    .where(and(eq(posts.slug, slug), eq(posts.kind, 'blog')))
    .get();
}

/** Fetch a published log by id. */
export function getPublishedLog(id: string): Post | undefined {
  return db
    .select()
    .from(posts)
    .where(and(eq(posts.id, id), eq(posts.kind, 'log'), eq(posts.status, 'published')))
    .get();
}

/** All published posts for the RSS feed. */
export function getFeedPosts(limit = 30): Post[] {
  return listPosts({ limit, includeDrafts: false }).items;
}
