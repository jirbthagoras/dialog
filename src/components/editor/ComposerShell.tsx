import { useState } from 'react';
import LogComposer from './LogComposer';
import BlogEditor from './BlogEditor';

export interface ComposerShellProps {
  initialMode?: 'log' | 'blog';
}

/**
 * Mode switcher for the New Entry screen. Reads the initial mode from the
 * server-rendered `?mode=` query param so `/admin/new?mode=blog` deep-links.
 */
export default function ComposerShell({ initialMode = 'log' }: ComposerShellProps) {
  const [mode, setMode] = useState<'log' | 'blog'>(initialMode);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-sm border border-outline-variant font-label text-label-lg uppercase tracking-wider">
          <button
            type="button"
            onClick={() => setMode('log')}
            className={`flex items-center gap-2 px-4 py-2 ${mode === 'log' ? 'bg-on-background text-background' : 'text-on-surface-variant hover:text-on-background'}`}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
            </svg>
            Log Mode
          </button>
          <button
            type="button"
            onClick={() => setMode('blog')}
            className={`flex items-center gap-2 px-4 py-2 ${mode === 'blog' ? 'bg-on-background text-background' : 'text-on-surface-variant hover:text-on-background'}`}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M4 5h16v14H4z" />
              <path d="M8 9h8M8 13h8M8 17h5" />
            </svg>
            Blog Mode
          </button>
        </div>

        <a
          href="/admin"
          className="font-mono text-label-sm uppercase tracking-widest text-on-surface-variant transition-colors hover:text-primary"
        >
          ← Dashboard
        </a>
      </div>

      {mode === 'log' ? <LogComposer /> : <BlogEditor />}
    </div>
  );
}
