import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { slugify, normalizeTags, parseMdxFile } from './mdx-template';
import { compileMdx, isMdxCompileError } from './mdx-compiler';

describe('slugify', () => {
  it('basic', () => assert.equal(slugify('Hello World!'), 'hello-world'));
  it('strips diacritics', () => assert.equal(slugify('Café Résumé'), 'cafe-resume'));
  it('empty → untitled', () => assert.equal(slugify('!!!'), 'untitled'));
  it('collapses separators', () => assert.equal(slugify('a  --  b'), 'a-b'));
});

describe('normalizeTags', () => {
  it('lowercases, strips #, dedupes, drops non-strings', () => {
    assert.deepEqual(normalizeTags(['Homelab', 'homelab', '#Astro', '  ', 42]), [
      'homelab',
      'astro',
    ]);
  });
  it('non-array → []', () => assert.deepEqual(normalizeTags('nope'), []));
});

describe('parseMdxFile', () => {
  it('parses full frontmatter', () => {
    const r = parseMdxFile(
      `---\ntitle: My Post\ntags: ["A","b"]\nstatus: published\n---\n# Body\n`,
      'file',
    );
    assert.equal(r.frontmatter.title, 'My Post');
    assert.equal(r.frontmatter.slug, 'my-post');
    assert.equal(r.frontmatter.status, 'published');
    assert.deepEqual(r.frontmatter.tags, ['a', 'b']);
    assert.equal(r.body, '# Body');
  });

  it('falls back to filename and defaults to draft', () => {
    const r = parseMdxFile('no frontmatter here', 'my-file-name');
    assert.equal(r.frontmatter.title, 'my-file-name');
    assert.equal(r.frontmatter.slug, 'my-file-name');
    assert.equal(r.frontmatter.status, 'draft');
  });

  it('rejects invalid status', () => {
    assert.throws(
      () => parseMdxFile('---\nstatus: bogus\n---\nx', 'f'),
      (e: Error) => e.name === 'FrontmatterError',
    );
  });
});

describe('compileMdx', () => {
  it('compiles valid MDX to a function body', async () => {
    const code = await compileMdx('# hi');
    assert.match(code, /function-body|function MDXContent|arguments\[0\]/);
  });

  it('throws MdxCompileError with line info on bad syntax', async () => {
    await assert.rejects(
      () => compileMdx('<Broken'),
      (e: unknown) =>
        isMdxCompileError(e) && e.name === 'MdxCompileError' && typeof e.line === 'number',
    );
  });
});
