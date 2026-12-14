/**
 * Reading-time estimate from raw MDX source.
 * Strips fenced code blocks, JSX/HTML tags, and markdown syntax
 * before counting words at ~200 wpm.
 */

export const WORDS_PER_MINUTE = 200;

function stripForWordCount(rawMdx: string): string {
  return rawMdx
    // Fenced code blocks (``` and ~~~).
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    // HTML/JSX tags (incl. self-closing and MDX components).
    .replace(/<\/?[A-Za-z][^>]*>/g, ' ')
    // Inline code.
    .replace(/`[^`]*`/g, ' ')
    // Images.
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    // Links → keep text.
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    // Emphasis / heading markers.
    .replace(/[*_#>~|-]+/g, ' ');
}

export function wordCount(rawMdx: string): number {
  const text = stripForWordCount(rawMdx).trim();
  if (!text) return 0;
  return text.split(/\s+/).length;
}

/** Estimated reading time in whole minutes (minimum 1). */
export function readingTimeMinutes(rawMdx: string): number {
  return Math.max(1, Math.round(wordCount(rawMdx) / WORDS_PER_MINUTE));
}
