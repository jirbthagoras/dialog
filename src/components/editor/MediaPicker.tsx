import { useCallback, useEffect, useRef, useState } from 'react';
import { apiUpload, type UploadedMedia } from './lib';

export interface MediaItem {
  id: string;
  url: string;
  filename: string;
  relativePath: string;
  width: number | null;
  height: number | null;
  sizeBytes: number;
  markdown: string;
}

export interface MediaPickerProps {
  open: boolean;
  onClose: () => void;
  /** Called with markdown to insert at the caret. */
  onInsert: (markdown: string) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Modal media library: upload (drag/drop/paste/click) + gallery.
 * Insert emits markdown; Copy Markdown copies to the clipboard.
 */
export default function MediaPicker({ open, onClose, onInsert }: MediaPickerProps) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/media', { credentials: 'same-origin' });
      const data = await res.json();
      if (res.ok) setItems(data.items ?? []);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (open) load();
  }, [open, load]);

  const upload = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (list.length === 0) return;
      setBusy(true);
      setError(null);
      try {
        for (const file of list) {
          await apiUpload(file);
        }
        await load();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Upload failed');
      } finally {
        setBusy(false);
      }
    },
    [load],
  );

  // Paste-to-upload while the modal is open.
  useEffect(() => {
    if (!open) return;
    function onPaste(e: ClipboardEvent) {
      const files = Array.from(e.clipboardData?.files ?? []);
      if (files.length) {
        e.preventDefault();
        upload(files);
      }
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [open, upload]);

  if (!open) return null;

  async function copy(markdown: string, id: string) {
    try {
      await navigator.clipboard.writeText(markdown);
      setCopied(id);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      /* ignore */
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Media library"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-md border border-outline-variant bg-surface-container-lowest"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="flex items-center justify-between border-b border-outline-variant px-4 py-3">
          <h2 className="font-label text-label-lg uppercase tracking-wider">Media Library</h2>
          <button type="button" onClick={onClose} className="font-mono text-mono-md text-on-surface-variant hover:text-primary" aria-label="Close">
            ×
          </button>
        </header>

        <div className="overflow-y-auto p-4">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              upload(e.dataTransfer.files);
            }}
            className={`mb-4 flex flex-col items-center justify-center gap-1 rounded-sm border border-dashed px-4 py-6 text-center transition-colors ${
              dragging ? 'border-primary bg-surface-container' : 'border-outline-variant'
            }`}
          >
            <p className="font-mono text-mono-sm text-on-surface-variant">
              {busy ? 'Uploading…' : 'Drop images here, paste, or'}
            </p>
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              disabled={busy}
              className="rounded-sm border border-on-background px-3 py-1 font-label text-label-sm uppercase tracking-wider transition-colors hover:bg-on-background hover:text-background disabled:opacity-50"
            >
              Choose files
            </button>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) upload(e.target.files);
                e.target.value = '';
              }}
            />
          </div>

          {error && (
            <p className="mb-4 rounded-sm border border-light-error px-3 py-2 font-mono text-mono-sm text-light-error dark:border-dark-error dark:text-dark-error">
              {error}
            </p>
          )}

          {items.length === 0 ? (
            <p className="py-8 text-center font-mono text-mono-sm text-on-surface-variant">
              No media uploaded yet.
            </p>
          ) : (
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {items.map((m) => (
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
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onInsert(m.markdown);
                        onClose();
                      }}
                      className="flex-1 rounded-sm bg-primary px-2 py-1 font-label text-label-sm uppercase tracking-wider text-on-primary hover:opacity-90"
                    >
                      Insert
                    </button>
                    <button
                      type="button"
                      onClick={() => copy(m.markdown, m.id)}
                      className="flex-1 rounded-sm border border-outline-variant px-2 py-1 font-label text-label-sm uppercase tracking-wider hover:bg-surface-container-high"
                    >
                      {copied === m.id ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
