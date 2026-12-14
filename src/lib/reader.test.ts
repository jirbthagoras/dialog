import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readingTimeMinutes, wordCount } from './reading-time';
import { formatDate, formatDateTime } from './format';
import { extractToc } from './toc';

describe('reading time', () => {
  it('counts plain words', () => {
    assert.equal(wordCount('one two three four'), 4);
  });

  it('ignores fenced code blocks', () => {
    const src = 'hello world\n```ts\nconst x = 1; // lots of code here\n```\nbye';
    assert.equal(wordCount(src), 3);
  });

  it('ignores JSX tags', () => {
    assert.equal(wordCount('<Callout title="x">hi there</Callout>'), 2);
  });

  it('keeps link text, drops the URL', () => {
    assert.equal(wordCount('[click here](https://example.com/a/b/c)'), 2);
  });

  it('minimum is 1 minute', () => {
    assert.equal(readingTimeMinutes('short'), 1);
  });

  it('scales with length', () => {
    const long = Array.from({ length: 600 }, () => 'word').join(' ');
    assert.equal(readingTimeMinutes(long), 3);
  });
});

describe('date formatting', () => {
  it('formats date as YYYY-MM-DD', () => {
    assert.equal(formatDate(new Date(2026, 11, 11, 12).getTime()), '2026-12-11');
  });

  it('formats datetime with HH:MM', () => {
    assert.match(formatDateTime(new Date(2026, 11, 13, 8, 14).getTime()), /^2026-12-13 08:14$/);
  });
});

describe('extractToc', () => {
  it('extracts h2/h3 ids and text from compiled MDX', () => {
    const compiled = `_jsx(_components.h2, { id: "first-heading", children: "First Heading" })
_jsx(_components.h3, { id: "nested", children: "Nested" })`;
    const toc = extractToc(compiled);
    assert.deepEqual(
      toc.map((t) => ({ id: t.id, text: t.text, depth: t.depth })),
      [
        { id: 'first-heading', text: 'First Heading', depth: 2 },
        { id: 'nested', text: 'Nested', depth: 3 },
      ],
    );
  });

  it('returns an empty list when there are no headings', () => {
    assert.deepEqual(extractToc('const x = 1;'), []);
  });
});
