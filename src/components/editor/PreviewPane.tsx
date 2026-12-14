import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { mdxComponents } from '../mdx';

export interface PreviewPaneProps {
  rawMdx: string;
  /** Debounce delay in ms before compiling (default 400). */
  debounceMs?: number;
}

type PreviewState =
  | { status: 'idle' }
  | { status: 'compiling' }
  | { status: 'ok'; Content: ComponentType<{ components?: Record<string, ComponentType<any>> }> }
  | { status: 'error'; message: string; line?: number; column?: number };

/**
 * Live compiled preview.
 *
 * 1. POST the raw MDX to /api/preview (server compiles with the exact same
 *    pipeline as compile-on-write, so what you see is what will be stored).
 * 2. Evaluate the returned function body in the browser with `run()` from
 *    @mdx-js/mdx and render it against the shared `mdxComponents` map.
 *
 * Same trust model as the reader: only the single admin can reach this page,
 * and the code was just compiled from their own input.
 */
export default function PreviewPane({ rawMdx, debounceMs = 400 }: PreviewPaneProps) {
  const [state, setState] = useState<PreviewState>({ status: 'idle' });
  const runRef = useRef<typeof import('@mdx-js/mdx')['run'] | null>(null);

  // Lazily load the MDX runtime only when the preview pane first renders.
  useEffect(() => {
    let cancelled = false;
    import('@mdx-js/mdx').then((mod) => {
      if (!cancelled) runRef.current = mod.run;
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (rawMdx.trim() === '') {
      setState({ status: 'idle' });
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setState({ status: 'compiling' });
      try {
        const res = await fetch('/api/preview', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rawMdx }),
          credentials: 'same-origin',
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (!res.ok) {
          setState({
            status: 'error',
            message: data.error ?? `Preview failed (${res.status})`,
            line: data.line,
            column: data.column,
          });
          return;
        }

        // Make sure the runtime is loaded (first compile may beat the import).
        if (!runRef.current) {
          const mod = await import('@mdx-js/mdx');
          runRef.current = mod.run;
        }
        const mod = (await runRef.current(data.compiledCode, jsxRuntime)) as {
          default: ComponentType<{ components?: Record<string, ComponentType<any>> }>;
        };
        if (cancelled) return;
        setState({ status: 'ok', Content: mod.default });
      } catch (err) {
        if (cancelled) return;
        setState({
          status: 'error',
          message: err instanceof Error ? err.message : 'Preview failed',
        });
      }
    }, debounceMs);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [rawMdx, debounceMs]);

  const statusLabel = useMemo(() => {
    switch (state.status) {
      case 'compiling':
        return 'Compiling…';
      case 'ok':
        return 'MDX OK · 0 errors';
      case 'error':
        return 'MDX error';
      default:
        return 'Nothing to preview';
    }
  }, [state.status]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-outline-variant px-3 py-2">
        <h3 className="font-label text-label-sm uppercase tracking-widest text-on-surface-variant">
          Compiled Preview
        </h3>
        <span
          className={`font-mono text-label-sm uppercase tracking-widest ${
            state.status === 'error'
              ? 'text-light-error dark:text-dark-error'
              : state.status === 'ok'
                ? 'text-primary'
                : 'text-on-surface-variant'
          }`}
        >
          {statusLabel}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {state.status === 'error' && (
          <div className="rounded-sm border border-light-error px-3 py-2 font-mono text-mono-sm text-light-error dark:border-dark-error dark:text-dark-error">
            <p className="whitespace-pre-wrap">{state.message}</p>
            {(state.line || state.column) && (
              <p className="mt-1 text-outline">
                {state.line ? `line ${state.line}` : ''}
                {state.line && state.column ? ', ' : ''}
                {state.column ? `col ${state.column}` : ''}
              </p>
            )}
          </div>
        )}

        {state.status === 'idle' && (
          <p className="font-mono text-mono-sm text-on-surface-variant">
            Start writing to see the compiled result.
          </p>
        )}

        {state.status === 'ok' && (
          <div className="prose prose-neutral dark:prose-invert max-w-none prose-headings:font-display">
            <state.Content components={mdxComponents} />
          </div>
        )}
      </div>
    </div>
  );
}
