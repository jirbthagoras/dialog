import { compile } from '@mdx-js/mdx';
import remarkGfm from 'remark-gfm';
import rehypeSlug from 'rehype-slug';
import rehypePrettyCode from 'rehype-pretty-code';

/**
 * Write-time MDX compiler.
 *
 * Contract: receives a **frontmatter-free** MDX body (callers must strip YAML
 * frontmatter first — see `parseMdxFile` in `mdx-template.ts`). Runs expensive
 * work (Shiki syntax highlighting via rehype-pretty-code) exactly once, at
 * write time, so `GET` handlers only execute the resulting function body.
 */

export interface MdxCompileError extends Error {
  name: 'MdxCompileError';
  /** 1-based line number from the compiler, when available. */
  line?: number;
  /** 1-based column number from the compiler, when available. */
  column?: number;
}

export function isMdxCompileError(err: unknown): err is MdxCompileError {
  return err instanceof Error && err.name === 'MdxCompileError';
}

/**
 * Compile an MDX body string to a JavaScript function-body string.
 *
 * @param bodyMdx MDX source with NO YAML frontmatter.
 * @returns Compiled JS function-body string, ready for `run()` at read time.
 * @throws {MdxCompileError} On syntax errors, carrying line/column info.
 */
export async function compileMdx(bodyMdx: string): Promise<string> {
  try {
    const vfile = await compile(bodyMdx, {
      outputFormat: 'function-body',
      remarkPlugins: [remarkGfm],
      rehypePlugins: [
        rehypeSlug,
        [rehypePrettyCode, { theme: 'github-dark-dimmed' }],
      ],
    });
    return String(vfile);
  } catch (err: unknown) {
    const e = err as {
      message?: string;
      line?: number;
      column?: number;
      place?: { line?: number; column?: number };
      position?: { start?: { line?: number; column?: number } };
    };
    const compileError: MdxCompileError = Object.assign(
      new Error(e?.message ?? 'MDX compilation failed'),
      {
        name: 'MdxCompileError' as const,
        line: e?.line ?? e?.place?.line ?? e?.position?.start?.line,
        column: e?.column ?? e?.place?.column ?? e?.position?.start?.column,
      },
    );
    throw compileError;
  }
}
