import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clientSlugify, insertAtCaret } from './lib';
import { normalizeTag } from './TagChips';

describe('clientSlugify', () => {
  it('lowercases and hyphenates', () => {
    assert.equal(clientSlugify('Why Compile-on-Write MDX Wins'), 'why-compile-on-write-mdx-wins');
  });

  it('strips diacritics', () => {
    assert.equal(clientSlugify('Café Déjà Vu'), 'cafe-deja-vu');
  });

  it('collapses punctuation and separators', () => {
    assert.equal(clientSlugify('Hello,   World!! 2026'), 'hello-world-2026');
  });

  it('trims leading/trailing hyphens', () => {
    assert.equal(clientSlugify('  --hello--  '), 'hello');
  });

  it('returns empty for symbol-only input', () => {
    assert.equal(clientSlugify('!!!'), '');
  });
});

describe('normalizeTag', () => {
  it('lowercases, trims, strips a leading #', () => {
    assert.equal(normalizeTag('  #Homelab '), 'homelab');
  });

  it('keeps inner hyphens', () => {
    assert.equal(normalizeTag('self-hosted'), 'self-hosted');
  });

  it('empty stays empty', () => {
    assert.equal(normalizeTag('   '), '');
  });
});

describe('insertAtCaret', () => {
  it('inserts at the caret position', () => {
    const [next, caret] = insertAtCaret('hello world', 'big ', 6, 6);
    assert.equal(next, 'hello big world');
    assert.equal(caret, 10);
  });

  it('replaces a selection', () => {
    const [next] = insertAtCaret('hello world', 'there', 6, 11);
    assert.equal(next, 'hello there');
  });

  it('replaces a selection with an image on its own line', () => {
    const [next] = insertAtCaret('hello world', '![img](/u/x.webp)', 6, 11);
    assert.equal(next, 'hello \n![img](/u/x.webp)');
  });

  it('adds a leading newline when mid-line', () => {
    const [next] = insertAtCaret('abc', '![img](/u/x.webp)', 3, 3);
    assert.equal(next, 'abc\n![img](/u/x.webp)');
  });

  it('does not add a newline at the start of the document', () => {
    const [next] = insertAtCaret('', '![img](/u/x.webp)', 0, 0);
    assert.equal(next, '![img](/u/x.webp)');
  });

  it('does not add a newline right after an existing newline', () => {
    const [next] = insertAtCaret('line\n', '![img](/u/x.webp)', 5, 5);
    assert.equal(next, 'line\n![img](/u/x.webp)');
  });
});
