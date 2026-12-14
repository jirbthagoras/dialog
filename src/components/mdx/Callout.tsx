import type { ReactNode } from 'react';

export type CalloutType = 'info' | 'warning' | 'tip';

export interface CalloutProps {
  /** Box title (rendered as a small uppercase label). */
  title?: string;
  /** Visual variant. */
  type?: CalloutType;
  children?: ReactNode;
}

const STYLES: Record<
  CalloutType,
  { border: string; badge: string; label: string }
> = {
  info: {
    border: 'border-outline-variant',
    badge: 'bg-surface-container-high',
    label: 'text-on-surface-variant',
  },
  warning: {
    border: 'border-light-error dark:border-dark-error',
    badge: 'bg-light-error-container dark:bg-dark-error-container',
    label: 'text-light-on-error-container dark:text-dark-on-error-container',
  },
  tip: {
    border:
      'border-light-tertiary-container dark:border-dark-tertiary-container',
    badge:
      'bg-light-tertiary-container dark:bg-dark-tertiary-container',
    label:
      'text-light-on-tertiary-container dark:text-dark-on-tertiary-container',
  },
};

export default function Callout({
  title,
  type = 'info',
  children,
}: CalloutProps) {
  const s = STYLES[type] ?? STYLES.info;
  return (
    <aside className={`my-6 border border-l-4 ${s.border} rounded-sm`}>
      {title && (
        <div
          className={`inline-block px-2 py-0.5 font-label text-label-sm uppercase tracking-wider ${s.badge} ${s.label}`}
        >
          {title}
        </div>
      )}
      <div className="px-4 py-3 text-body-md [&>p]:mt-0 [&>p:last-child]:mb-0">
        {children}
      </div>
    </aside>
  );
}
