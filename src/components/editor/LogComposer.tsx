import { useCallback, useEffect, useRef, useState } from 'react';
import TagChips from './TagChips';
import MediaPicker from './MediaPicker';
import { apiPost, insertAtCaret, storage } from './lib';

export interface LogComposerProps {
  /** Existing log for edit mode. */
  initial?: {
    id: string;
    rawMdx: string;
    title: string | null;
    tags: string[];
    status: 'draft' | 'published';
  };
}

const DRAFT_KEY = 'dialog:draft:log';

/**
 * WIRE DISPATCH · INSTANT PUBLISH
 * Auto-growing textarea, optional title, tag chips, Ctrl/Cmd+Enter to post,
 * and inline image upload (paste / drag / picker) that inserts markdown.
 */
export default function LogComposer({ initial }: LogComposerProps) {
  const isEdit = Boolean(initial);
  const [body, setBody] = useState(initial?.rawMdx ?? '');
  const [title, setTitle] = useState(initial?.title ?? '');
  const [showTitle, setShowTitle] = useState(Boolean(initial?.title));
  const [tags, setTags] = useState<string[]>(initial?.tags ?? []);
  const [status, setStatus] = useState<'draft' | 'published'>(initial?.status ?? 'published');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Autosave (create mode only) so a refresh never loses a thought.
  useEffect(() => {
    if (isEdit) return;
    const timer = setTimeout(() => {
      if (body.trim() === '' && tags.length === 0 && title.trim() === '') {
        storage.remove(DRAFT_KEY);
      } else {
        storage.set(DRAFT_KEY, JSON.stringify({ body, title, tags, status }));
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [body, title, tags, status, isEdit]);

  const autoGrow = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, []);

  useEffect(autoGrow, [body, autoGrow]);

  const insert = useCallback(
    (markdown: string) => {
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
    },
    [body],
  );

  // Paste an image anywhere in the composer → upload + insert.
  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) =>
        f.type.startsWith('image/'),
      );
      if (files.length === 0) return;
      e.preventDefault();
      void uploadFiles(files);
    }
    const el = textareaRef.current;
    el?.addEventListener('paste', onPaste);
    return () => el?.removeEventListener('paste', onPaste);
  });

  async function uploadFiles(files: File[]) {
    setUploading(true);
    setError(null);
    try {
      for (const file of files) {
        const { apiUpload } = await import('./lib');
        const media = await apiUpload(file);
        insert(`![${file.name.replace(/\.[^.]+$/, '')}](${media.url})`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function submit() {
    if (body.trim() === '') {
      setError('Write something first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payload = {
        kind: 'log' as const,
        rawMdx: body,
        title: title.trim() || null,
        tags,
        status,
      };
      if (isEdit) {
        const { apiPut } = await import('./lib');
        await apiPut(`/api/posts/${initial!.id}`, payload);
        storage.remove(DRAFT_KEY);
        window.location.href = '/admin';
      } else {
        await apiPost('/api/posts', payload);
        storage.remove(DRAFT_KEY);
        window.location.href = '/admin';
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save');
      setBusy(false);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      void submit();
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-outline-variant pb-3">
        <p className="font-mono text-label-sm uppercase tracking-widest text-primary">
          Wire Dispatch · Instant Publish
        </p>
        <span className="font-mono text-label-sm text-on-surface-variant">
          {body.trim().split(/\s+/).filter(Boolean).length} words
        </span>
      </div>

      <button
        type="button"
        onClick={() => setShowTitle((v) => !v)}
        className="flex items-center gap-1 font-mono text-label-sm uppercase tracking-widest text-on-surface-variant hover:text-primary"
      >
        <span aria-hidden="true">+</span>
        {showTitle ? 'Remove title' : 'Add optional title'}
      </button>

      {showTitle && (
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Optional title"
          className="w-full rounded-sm border border-outline-variant bg-surface-container-lowest px-3 py-2 font-display text-headline-sm outline-none focus:border-on-background"
        />
      )}

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const files = Array.from(e.dataTransfer.files).filter((f) =>
            f.type.startsWith('image/'),
          );
          if (files.length) void uploadFiles(files);
        }}
      >
        <textarea
          ref={textareaRef}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={onKeyDown}
          rows={5}
          placeholder="What's on your mind? MDX is supported — paste an image to upload it."
          className="w-full resize-none rounded-sm border border-outline-variant bg-surface-container-lowest px-4 py-3 font-body text-body-md outline-none focus:border-on-background"
        />
      </div>

      <TagChips value={tags} onChange={setTags} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            disabled={uploading}
            className="rounded-sm border border-outline-variant px-3 py-1.5 font-label text-label-sm uppercase tracking-wider transition-colors hover:bg-surface-container-high disabled:opacity-50"
          >
            {uploading ? 'Uploading…' : 'Attach image'}
          </button>
          <label className="flex items-center gap-1 font-mono text-label-sm uppercase tracking-widest text-on-surface-variant">
            <input
              type="checkbox"
              checked={status === 'draft'}
              onChange={(e) => setStatus(e.target.checked ? 'draft' : 'published')}
            />
            Draft
          </label>
        </div>

        <div className="flex items-center gap-3">
          <span className="hidden font-mono text-label-sm text-on-surface-variant sm:inline">
            Shortcut: Ctrl+Enter
          </span>
          <button
            type="button"
            onClick={() => void submit()}
            disabled={busy}
            className="rounded-sm bg-primary px-4 py-2 font-label text-label-lg uppercase tracking-wider text-on-primary transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {busy ? 'Posting…' : isEdit ? 'Save Log' : status === 'draft' ? 'Save Draft' : 'Post Log'}
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-sm border border-light-error px-3 py-2 font-mono text-mono-sm text-light-error dark:border-dark-error dark:text-dark-error">
          {error}
        </p>
      )}

      <MediaPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onInsert={insert} />
    </div>
  );
}
