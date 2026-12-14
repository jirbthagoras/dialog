/**
 * Shared client-side utilities for the admin composers.
 */

/** POST JSON and unwrap the response, throwing Error(message) on failure. */
export async function apiPost<T = unknown>(
  url: string,
  body: unknown,
): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error ?? `Request failed (${res.status})`);
    (err as Error & { status?: number }).status = res.status;
    (err as Error & { line?: number }).line = data.line;
    (err as Error & { column?: number }).column = data.column;
    throw err;
  }
  return data as T;
}

/** PUT JSON and unwrap the response, throwing Error(message) on failure. */
export async function apiPut<T = unknown>(
  url: string,
  body: unknown,
): Promise<T> {
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

/** DELETE and return success. */
export async function apiDelete(url: string): Promise<boolean> {
  const res = await fetch(url, { method: 'DELETE', credentials: 'same-origin' });
  return res.ok;
}

/** Upload a file via multipart POST; returns the saved media descriptor. */
export interface UploadedMedia {
  id: string;
  url: string;
  markdown: string;
  width: number;
  height: number;
}

export async function apiUpload(file: File, alt?: string): Promise<UploadedMedia> {
  const form = new FormData();
  form.append('file', file);
  if (alt) form.append('alt', alt);
  const res = await fetch('/api/upload', {
    method: 'POST',
    body: form,
    credentials: 'same-origin',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error ?? `Upload failed (${res.status})`);
  }
  return data as UploadedMedia;
}

/** Auto-slugify a title for the blog editor's slug field default. */
export function clientSlugify(input: string): string {
  return (
    input
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 120) || ''
  );
}

/**
 * Insert text at the caret of a textarea, returning [newValue, caretIndex].
 * Block-level inserts (images) get a leading newline when they would otherwise
 * land mid-line; inline text replacements do not.
 */
export function insertAtCaret(
  current: string,
  insert: string,
  selectionStart: number,
  selectionEnd: number,
): [string, number] {
  const before = current.slice(0, selectionStart);
  const after = current.slice(selectionEnd);
  const isBlock = /^!\[/.test(insert) || insert.includes('\n');
  const needsNewlineBefore =
    isBlock && before.length > 0 && !before.endsWith('\n') ? '\n' : '';
  const composed = `${before}${needsNewlineBefore}${insert}${after}`;
  const caret = before.length + needsNewlineBefore.length + insert.length;
  return [composed, caret];
}

/** localStorage helpers that never throw (private mode, disabled storage). */
export const storage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* ignore */
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      /* ignore */
    }
  },
};
