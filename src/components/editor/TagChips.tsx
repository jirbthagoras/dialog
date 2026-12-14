import { useRef, useState, type KeyboardEvent } from 'react';

export interface TagChipsProps {
  value: string[];
  onChange: (tags: string[]) => void;
  placeholder?: string;
}

/** Normalize a raw tag string: lowercase, strip leading #, trim. */
export function normalizeTag(raw: string): string {
  return raw.trim().toLowerCase().replace(/^#/, '');
}

/**
 * Chip-style tag input. Enter or comma commits a tag; Backspace on an empty
 * input removes the last chip.
 */
export default function TagChips({ value, onChange, placeholder = 'Add tag' }: TagChipsProps) {
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  function commit(raw: string) {
    const tag = normalizeTag(raw);
    if (tag && !value.includes(tag)) onChange([...value, tag]);
    setDraft('');
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commit(draft);
    } else if (e.key === 'Backspace' && draft === '' && value.length > 0) {
      e.preventDefault();
      onChange(value.slice(0, -1));
    }
  }

  function remove(tag: string) {
    onChange(value.filter((t) => t !== tag));
  }

  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-sm border border-outline-variant bg-surface-container-lowest px-2 py-1.5 focus-within:border-on-background"
      onClick={() => inputRef.current?.focus()}
    >
      {value.map((tag) => (
        <span
          key={tag}
          className="inline-flex items-center gap-1 rounded-full bg-surface-container-high px-2 py-0.5 font-mono text-mono-sm"
        >
          #{tag}
          <button
            type="button"
            aria-label={`Remove tag ${tag}`}
            onClick={(e) => {
              e.stopPropagation();
              remove(tag);
            }}
            className="text-on-surface-variant hover:text-primary"
          >
            ×
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={() => commit(draft)}
        placeholder={value.length === 0 ? placeholder : ''}
        className="min-w-[6rem] flex-1 bg-transparent px-1 py-0.5 font-mono text-mono-sm outline-none"
      />
    </div>
  );
}
