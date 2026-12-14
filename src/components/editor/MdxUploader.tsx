import { useRef, useState } from 'react';

export interface MdxUploaderProps {
  onImported?: () => void;
}

interface ParsedPreview {
  title: string | null;
  slug: string | null;
  tags: string[];
  status: string;
  bodyPreview: string;
}

const MAX_BYTES = 2 * 1024 * 1024;

/** Very small frontmatter peek for the client-side preview only. */
function peekFrontmatter(raw: string, fallbackName: string): ParsedPreview {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const fm = match?.[1] ?? '';
  const body = match ? raw.slice(match[0].length) : raw;
  const get = (key: string): string | null => {
    const m = fm.match(new RegExp(`^${key}:\\s*(.+)$`, 'm'));
    return m ? m[1]!.trim().replace(/^["']|["']$/g, '') : null;
  };
  const tagsRaw = get('tags');
  const tags = tagsRaw
    ? tagsRaw
        .replace(/^\[|\]$/g, '')
        .split(',')
        .map((t) => t.trim().replace(/^["']|["']$/g, '').replace(/^#/, '').toLowerCase())
        .filter(Boolean)
    : [];
  return {
    title: get('title') ?? fallbackName,
    slug: get('slug'),
    tags,
    status: (get('status') ?? 'draft').toLowerCase(),
    bodyPreview: body.slice(0, 280),
  };
}

/**
 * Upload .mdx / .md (drag-drop or picker) → POST /api/posts/import.
 * Also links the canonical template for download.
 */
export default function MdxUploader({ onImported }: MdxUploaderProps) {
  const [preview, setPreview] = useState<ParsedPreview | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [overrideStatus, setOverrideStatus] = useState<'keep' | 'draft' | 'published'>('keep');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  async function pick(f: File) {
    setError(null);
    if (!/\.mdx?$/i.test(f.name)) {
      setError('Only .mdx or .md files can be imported.');
      return;
    }
    if (f.size > MAX_BYTES) {
      setError(`File is ${(f.size / 1024 / 1024).toFixed(1)} MB — the limit is 2 MB.`);
      return;
    }
    const text = await f.text();
    setFile(f);
    setPreview(peekFrontmatter(text, f.name.replace(/\.mdx?$/i, '')));
  }

  async function importNow() {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      if (overrideStatus !== 'keep') form.append('overrideStatus', overrideStatus);
      const res = await fetch('/api/posts/import', {
        method: 'POST',
        body: form,
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? `Import failed (${res.status})`);
        setBusy(false);
        return;
      }
      if (onImported) onImported();
      window.location.href = '/admin';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3">
        <p className="font-mono text-label-sm uppercase tracking-widest text-primary">
          Long-Form Essay · MDX Pipeline
        </p>
        <a
          href="/api/template"
          className="rounded-sm border border-outline-variant px-3 py-1 font-label text-label-sm uppercase tracking-wider hover:bg-surface-container-high"
        >
          Download .mdx Template
        </a>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files[0];
          if (f) void pick(f);
        }}
        className={`flex flex-col items-center justify-center gap-2 rounded-sm border border-dashed px-6 py-12 text-center transition-colors ${
          dragging ? 'border-primary bg-surface-container' : 'border-outline-variant'
        }`}
      >
        <p className="font-display text-headline-sm">Drop your .mdx file here</p>
        <p className="font-mono text-mono-sm text-on-surface-variant">
          YAML frontmatter is parsed automatically · max 2 MB
        </p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-2 rounded-sm border border-on-background px-4 py-2 font-label text-label-sm uppercase tracking-wider transition-colors hover:bg-on-background hover:text-background"
        >
          Choose file
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".mdx,.md,text/markdown"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void pick(f);
            e.target.value = '';
          }}
        />
      </div>

      {error && (
        <p className="rounded-sm border border-light-error px-3 py-2 font-mono text-mono-sm whitespace-pre-wrap text-light-error dark:border-dark-error dark:text-dark-error">
          {error}
        </p>
      )}

      {preview && (
        <div className="rounded-sm border border-outline-variant p-4">
          <p className="font-mono text-label-sm uppercase tracking-widest text-on-surface-variant">
            Frontmatter detected
          </p>
          <dl className="mt-2 grid gap-1 font-mono text-mono-sm">
            <div className="flex gap-2">
              <dt className="w-16 text-outline">title</dt>
              <dd>{preview.title ?? '—'}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 text-outline">slug</dt>
              <dd>{preview.slug ?? '(auto from title)'}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 text-outline">status</dt>
              <dd>{preview.status}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 text-outline">tags</dt>
              <dd>{preview.tags.length ? preview.tags.map((t) => `#${t}`).join(' ') : '—'}</dd>
            </div>
          </dl>
          <p className="mt-3 border-t border-outline-variant pt-3 font-body text-body-sm text-on-surface-variant">
            {preview.bodyPreview}
            {preview.bodyPreview.length >= 280 ? '…' : ''}
          </p>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 font-mono text-label-sm uppercase tracking-widest text-on-surface-variant">
              Status override
              <select
                value={overrideStatus}
                onChange={(e) => setOverrideStatus(e.target.value as typeof overrideStatus)}
                className="rounded-sm border border-outline-variant bg-surface-container-lowest px-2 py-1 font-mono text-mono-sm"
              >
                <option value="keep">Keep frontmatter</option>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => void importNow()}
              disabled={busy}
              className="ml-auto rounded-sm bg-primary px-4 py-2 font-label text-label-lg uppercase tracking-wider text-on-primary hover:opacity-90 disabled:opacity-50"
            >
              {busy ? 'Importing…' : 'Import Essay'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
