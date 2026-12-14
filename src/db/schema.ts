import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

/**
 * Unified table storing both short Logs and full Blog posts.
 * - `kind`: distinguishes micro-logs from long-form articles.
 * - `compiledCode`: pre-compiled MDX function body (produced on write, executed on read).
 */
export const posts = sqliteTable(
  'posts',
  {
    id: text('id').primaryKey(),
    kind: text('kind', { enum: ['log', 'blog'] }).notNull(),
    slug: text('slug').unique(),
    title: text('title'),
    summary: text('summary'),
    rawMdx: text('raw_mdx').notNull(),
    compiledCode: text('compiled_code').notNull(),
    status: text('status', { enum: ['draft', 'published'] })
      .notNull()
      .default('draft'),
    tags: text('tags').notNull().default('[]'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    index('idx_posts_status_created').on(t.status, t.createdAt),
    index('idx_posts_kind_status').on(t.kind, t.status, t.createdAt),
    index('idx_posts_slug').on(t.slug),
  ],
);

/**
 * Tracks uploaded files for cleanup and media library browsing.
 */
export const media = sqliteTable('media', {
  id: text('id').primaryKey(),
  filename: text('filename').notNull(),
  relativePath: text('relative_path').notNull().unique(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  width: integer('width'),
  height: integer('height'),
  altText: text('alt_text'),
  createdAt: integer('created_at').notNull(),
});

export type Post = typeof posts.$inferSelect;
export type NewPost = typeof posts.$inferInsert;
export type Media = typeof media.$inferSelect;
export type NewMedia = typeof media.$inferInsert;

// Keep `sql` import referenced for future partial indexes / defaults.
void sql;
