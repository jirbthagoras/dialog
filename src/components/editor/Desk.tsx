import { useMemo, useState } from 'react';
import { apiDelete } from './lib';
import type { MediaItem } from './MediaPicker';

export interface AdminPostRow {
  id: string;
  kind: 'log' | 'blog';
  title: string | null;
  slug: string | null;
  status: 'draft' | 'published';
  createdAt: number;
  updatedAt: number;
  excerpt: string;
  tags: string[];
}

export interface DeskProps {
  posts: AdminPostRow[];
  media: MediaItem[];
}

type Tab = 'all' | 'drafts' | 'media';

function fmt(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Editorial Desk island: post list with inline two-click delete, drafts tab,
 * and the media library grid. All data is SSR-provided by the page.
 */
export default function Desk({ posts: initialPosts, media }: DeskProps) {
  const [posts, setPosts] = useState(initialPosts);
  const [tab, setTab] = useState<Tab>('all');
  const [confirming, setConfirming] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const drafts = useMemo(() => posts.filter((p) => p.status === 'draft'), [posts]);
  const shown = tab === 'drafts' ? drafts : posts;

  async function remove(id: string) {
    const ok = await apiDelete(`/api/posts/${id}`);
    if (ok) {
      setPosts((prev) => prev.filter((p) => p.id !== id));
      setConfirming(null);
    } else {
      setError('Could not delete that post.');
    }
  }

  async function copy(markdown: string, id: string) {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* ignore */
    }
  }

  const tabBtn = (key: Tab, label: string, count: number) => (
    <button
      type="button"
      onClick={() => setTab(key)}
      className={`px-3 py-1 font-label text-label-sm uppercase tracking-wider transition-colors ${
        tab === key
          ? 'border-b-2 border-primary text-primary'
          : 'text-on-surface-variant hover:text-on-background'
      }`}
    >
      {label} ({count})
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant">
        <div className="flex gap-1">
          {tabBtn('all', 'All Posts', posts.length)}
          {tabBtn('drafts', 'Drafts', drafts.length)}
          {tabBtn('media', 'Media Library', media.length)}
        </div>
        <a
          href="/admin/new"
          className="mb-1 rounded-sm bg-primary px-4 py-2 font-label text-label-sm uppercase tracking-wider text-on-primary hover:opacity-90"
        >
          + New Entry
        </a>
      </div>

      {error && (
        <p className="rounded-sm border border-light-error px-3 py-2 font-mono text-mono-sm text-light-error dark:border-dark-error dark:text-dark-error">
          {error}
        </p>
      )}

      {tab !== 'media' && (
        <ul className="divide-y divide-outline-variant">
          {shown.length === 0 && (
            <li className="py-10 text-center font-mono text-mono-sm text-on-surface-variant">
              {tab === 'drafts' ? 'No drafts. Everything is published.' : 'No posts yet.'}
            </li>
          )}
          {shown.map((p) => (
            <li key={p.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-mono text-label-sm uppercase tracking-widest">
                  <span className="text-primary">{p.kind === 'blog' ? 'Essay' : 'Log'}</span>
                  <span
                    className={`rounded-sm px-1.5 py-0.5 ${
                      p.status === 'draft'
                        ? 'bg-light-error-container text-light-on-error-container dark:bg-dark-error-container dark:text-dark-on-error-container'
                        : 'bg-surface-container-high text-on-surface-variant'
                    }`}
                  >
                    {p.status}
                  </span>
                  <span className="text-outline">{fmt(p.createdAt)}</span>
                </p>
                <p className="mt-1 truncate font-display text-headline-sm">
                  {p.title ?? p.excerpt}
                </p>
                {p.tags.length > 0 && (
                  <p className="mt-1 font-mono text-mono-sm text-on-surface-variant">
                    {p.tags.map((t) => `#${t}`).join(' ')}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2 font-mono text-label-sm uppercase tracking-widest">
                {p.kind === 'blog' && p.slug && p.status === 'published' && (
                  <a
                    href={`/blog/${p.slug}`}
                    className="text-on-surface-variant hover:text-primary"
                  >
                    View
                  </a>
                )}
                {p.kind === 'log' && p.status === 'published' && (
                  <a href={`/log/${p.id}`} className="text-on-surface-variant hover:text-primary">
                    View
                  </a>
                )}
                <a
                  href={`/admin/edit/${p.id}`}
                  className="text-on-surface-variant hover:text-primary"
                >
                  Edit
                </a>
                {confirming === p.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void remove(p.id)}
                      className="text-light-error hover:underline dark:text-dark-error"
                    >
                      Sure?
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirming(null)}
                      className="text-on-surface-variant hover:text-on-background"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirming(p.id)}
                    className="text-on-surface-variant hover:text-light-error dark:hover:text-dark-error"
                  >
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {tab === 'media' && (
        <div>
          {media.length === 0 ? (
            <p className="py-10 text-center font-mono text-mono-sm text-on-surface-variant">
              No media uploaded yet. Attach an image in the composer.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
              {media.map((m) => (
                <li key={m.id} className="rounded-sm border border-outline-variant p-2">
                  <img
                    src={m.url}
                    alt={m.filename}
                    loading="lazy"
                    className="mb-2 aspect-video w-full rounded-sm object-cover"
                  />
                  <p className="truncate font-mono text-mono-sm text-on-surface-variant" title={m.relativePath}>
                    {m.relativePath}
                  </p>
                  <p className="font-mono text-label-sm text-outline">
                    {m.width && m.height ? `${m.width}×${m.height} · ` : ''}
                    {formatBytes(m.sizeBytes)}
                  </p>
                  <button
                    type="button"
                    onClick={() => void copy(m.markdown, m.id)}
                    className="mt-2 w-full rounded-sm border border-outline-variant px-2 py-1 font-label text-label-sm uppercase tracking-wider hover:bg-surface-container-high"
                  >
                    {copied === m.id ? 'Copied' : 'Copy Markdown'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
