import { useEffect, useMemo, useRef, useState } from 'react';
import TagChips from './TagChips';
import MediaPicker from './MediaPicker';
import PreviewPane from './PreviewPane';
import MdxUploader from './MdxUploader';
import { apiPost, apiPut, clientSlugify, insertAtCaret, storage, type UploadedMedia } from './lib';

export interface BlogEditorProps {
  /** Existing essay for edit mode. */
  initial?: {
    id: string;
    title: string | null;
    slug: string | null;
    summary: string | null;
    rawMdx: string;
    tags: string[];
    status: 'draft' | 'published';
  };
}

type Tab = 'write' | 'upload';

const DRAFT_KEY = 'dialog:draft:blog';

interface Draft {
  title: string;
  slug: string;
  summary: string;
  rawMdx: string;
  tags: string[];
  slugTouched: boolean;
}

/**
 * LONG-FORM ESSAY · MDX PIPELINE
 * Two tabs: split-pane editor (source + compiled preview) and .mdx importer.
 * Autosaves to localStorage in create mode and offers recovery.
 */
export default function BlogEditor({ initial }: BlogEditorProps) {
  const isEdit = Boolean(initial);

  const [tab, setTab] = useState<Tab>('write');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [summary, setSummary] = useState(initial?.summary ?? '');
  const [body, setBody] = useState(initial?.rawMdx ?? '');
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [status, setStatus] = useState<'draft' | 'published'>(initial?.status ?? 'draft');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [recovered, setRecovered] = useState<Draft | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-derive the slug from the title until the admin edits it manually.
  useEffect(() => {
    if (!slugTouched) setSlug(clientSlugify(title));
  }, [title, slugTouched]);

  // Recover an autosaved draft (create mode only) on mount.
  useEffect(() => {
    if (isEdit) return;
    const raw = storage.get(DRAFT_KEY);
    if (!raw) return;
    try {
      const d = JSON.parse(raw) as Draft;
      if ((d.rawMdx ?? '').trim() || (d.title ?? '').trim()) setRecovered(d);
    } catch {
      /* ignore */
    }
  }, [isEdit]);

  function restoreDraft() {
    if (!recovered) return;
    setTitle(recovered.title ?? '');
    setSlug(recovered.slug ?? '');
    setSlugTouched(Boolean(recovered.slugTouched));
    setSummary(recovered.summary ?? '');
    setBody(recovered.rawMdx ?? '');
    setTags(Array.isArray(recovered.tags) ? recovered.tags : []);
    setRecovered(null);
  }

  // Debounced autosave.
  useEffect(() => {
    if (isEdit || recovered) return;
    const timer = setTimeout(() => {
      if (body.trim() === '' && title.trim() === '') {
        storage.remove(DRAFT_KEY);
      } else {
        storage.set(DRAFT_KEY, JSON.stringify({ title, slug, summary, rawMdx: body, tags, slugTouched }));
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [body, title, slug, summary, tags, slugTouched, isEdit, recovered]);

  const words = useMemo(
    () => body.trim().split(/\s+/).filter(Boolean).length,
    [body],
  );

  const insert = (markdown: string) => {
    const el = textareaRef.current;
    if (!el) {
      setBody((b) => `${b}\n${markdown}`);
      return;
    }
    const [next, caret] = insertAtCaret(
      body,
      markdown,
      el.selectionStart ?? body.length,
      el.selectionEnd ?? body.length,
    );
    setBody(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(caret, caret);
    });
  };

  async function uploadFiles(files: File[]) {
    for (const file of files) {
      const media: UploadedMedia = await (await import('./lib')).apiUpload(file);
      insert(`![${file.name.replace(/\.[^.]+$/, '')}](${media.url})`);
    }
  }

  async function save(target: 'draft' | 'published') {
    if (title.trim() === '') {
      setError('A title is required for essays.');
      return;
    }
    if (body.trim() === '') {
      setError('Write some MDX content first.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    const payload = {
      kind: 'blog' as const,
      title: title.trim(),
      slug: slug || null,
      summary: summary.trim() || null,
      rawMdx: body,
      tags,
      status: target,
    };
    try {
      if (isEdit) {
        await apiPut(`/api/posts/${initial!.id}`, payload);
      } else {
        await apiPost('/api/posts', payload);
      }
      storage.remove(DRAFT_KEY);
      window.location.href = '/admin';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
      setBusy(false);
    }
  }

  const fieldClass =
    'w-full rounded-sm border border-outline-variant bg-surface-container-lowest px-3 py-2 font-body text-body-md outline-none focus:border-on-background';
  const labelClass =
    'block font-label text-label-sm uppercase tracking-widest text-on-surface-variant';

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3">
        <p className="font-mono text-label-sm uppercase tracking-widest text-primary">
          Long-Form Essay · MDX Pipeline
        </p>
        <div className="flex rounded-sm border border-outline-variant font-label text-label-sm uppercase tracking-wider">
          <button
            type="button"
            onClick={() => setTab('write')}
            className={`px-3 py-1 ${tab === 'write' ? 'bg-on-background text-background' : 'text-on-surface-variant hover:text-on-background'}`}
          >
            Write in Editor
          </button>
          <button
            type="button"
            onClick={() => setTab('upload')}
            className={`px-3 py-1 ${tab === 'upload' ? 'bg-on-background text-background' : 'text-on-surface-variant hover:text-on-background'}`}
          >
            Upload .mdx
          </button>
        </div>
      </div>

      {recovered && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-outline-variant bg-surface-container px-3 py-2">
          <p className="font-mono text-mono-sm text-on-surface-variant">
            Unsaved draft detected ({recovered.title || 'untitled'}). Restore it?
          </p>
          <span className="flex gap-2">
            <button
              type="button"
              onClick={restoreDraft}
              className="rounded-sm bg-primary px-3 py-1 font-label text-label-sm uppercase tracking-wider text-on-primary hover:opacity-90"
            >
              Restore
            </button>
            <button
              type="button"
              onClick={() => {
                storage.remove(DRAFT_KEY);
                setRecovered(null);
              }}
              className="rounded-sm border border-outline-variant px-3 py-1 font-label text-label-sm uppercase tracking-wider hover:bg-surface-container-high"
            >
              Discard
            </button>
          </span>
        </div>
      )}

      {tab === 'upload' && (isEdit ? (
        <p className="font-mono text-mono-sm text-on-surface-variant">
          Import is for new essays — to edit this one, use the editor tab.
        </p>
      ) : (
        <MdxUploader />
      ))}

      {tab === 'write' && (
        <div className="space-y-4">
          {/* Metadata */}
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="be-title">
                Title *
              </label>
              <input
                id="be-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={`${fieldClass} mt-1 font-display text-headline-sm`}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="be-slug">
                Slug {slugTouched ? '' : '(auto from title)'}
              </label>
              <input
                id="be-slug"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(clientSlugify(e.target.value) === '' ? e.target.value.toLowerCase() : clientSlugify(e.target.value));
                }}
                placeholder="auto-generated"
                className={`${fieldClass} mt-1 font-mono text-mono-md`}
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="be-summary">
                Summary
              </label>
              <input
                id="be-summary"
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Shown in the stream and meta description"
                className={`${fieldClass} mt-1`}
              />
            </div>
            <div className="flex items-end gap-4">
              <div className="flex-1">
                <label className={labelClass} htmlFor="be-status">
                  Status
                </label>
                <select
                  id="be-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'draft' | 'published')}
                  className={`${fieldClass} mt-1`}
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                </select>
              </div>
              <div className="pb-1 font-mono text-label-sm text-on-surface-variant">
                {words} words · ~{Math.max(1, Math.round(words / 200))} min
              </div>
            </div>
          </div>

          <div>
            <label className={labelClass}>Tags</label>
            <div className="mt-1">
              <TagChips value={tags} onChange={setTags} />
            </div>
          </div>

          {/* Split pane: source + preview */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="flex flex-col">
              <div className="flex items-center justify-between border-b border-outline-variant px-3 py-2">
                <h3 className="font-label text-label-sm uppercase tracking-widest text-on-surface-variant">
                  MDX Source
                </h3>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="flex items-center gap-1 font-label text-label-sm uppercase tracking-wider text-on-surface-variant hover:text-primary"
                >
                  Insert Media
                </button>
              </div>
              <textarea
                ref={textareaRef}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                onDrop={(e) => {
                  const files = Array.from(e.dataTransfer.files).filter((f) =>
                    f.type.startsWith('image/'),
                  );
                  if (files.length === 0) return;
                  e.preventDefault();
                  void uploadFiles(files);
                }}
                onPaste={(e) => {
                  const files = Array.from(e.clipboardData.files).filter((f) =>
                    f.type.startsWith('image/'),
                  );
                  if (files.length === 0) return;
                  e.preventDefault();
                  void uploadFiles(files);
                }}
                rows={16}
                placeholder={'## Heading\n\nWrite MDX — <Callout type="info">…</Callout> works. Paste an image to upload it.'}
                className="min-h-80 w-full flex-1 resize-y rounded-sm border border-outline-variant bg-surface-container-lowest px-4 py-3 font-mono text-mono-md leading-relaxed outline-none focus:border-on-background"
              />
            </div>

            <div className="flex min-h-80 flex-col rounded-sm border border-outline-variant bg-surface-container-lowest">
              <PreviewPane rawMdx={body} />
            </div>
          </div>

          {error && (
            <p className="rounded-sm border border-light-error px-3 py-2 font-mono text-mono-sm whitespace-pre-wrap text-light-error dark:border-dark-error dark:text-dark-error">
              {error}
            </p>
          )}
          {notice && (
            <p className="font-mono text-mono-sm text-primary">{notice}</p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-outline-variant pt-4">
            <p className="hidden font-mono text-label-sm text-on-surface-variant sm:inline">
              Writing locally in Neovim or VS Code?{' '}
              <a href="/api/template" className="text-primary hover:underline">
                Grab the canonical template
              </a>
              .
            </p>
            <span className="flex gap-3">
              <button
                type="button"
                onClick={() => void save('draft')}
                disabled={busy}
                className="rounded-sm border border-on-background px-4 py-2 font-label text-label-lg uppercase tracking-wider transition-colors hover:bg-on-background hover:text-background disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Save Draft'}
              </button>
              <button
                type="button"
                onClick={() => void save('published')}
                disabled={busy}
                className="rounded-sm bg-primary px-4 py-2 font-label text-label-lg uppercase tracking-wider text-on-primary hover:opacity-90 disabled:opacity-50"
              >
                {busy ? 'Publishing…' : 'Publish Essay'}
              </button>
            </span>
          </div>
        </div>
      )}

      <MediaPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onInsert={insert} />
    </div>
  );
}
