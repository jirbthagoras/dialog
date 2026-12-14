import { run } from '@mdx-js/mdx';
import * as runtime from 'react/jsx-runtime';
import type { ComponentType } from 'react';

/**
 * Read-time MDX evaluator.
 *
 * Executes the pre-compiled function body stored in the database. No Shiki,
 * no remark/rehype, no AST parsing — just function evaluation. A tiny LRU
 * cache avoids re-evaluating the same body on repeated reads.
 */

export interface MdxModule {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  default: ComponentType<any>;
  [key: string]: unknown;
}

export type MdxContent = MdxModule['default'];

const CACHE_SIZE = 128;
const cache = new Map<string, MdxModule>();

/**
 * Evict the oldest entry when the cache is full. Map preserves insertion
 * order; re-reading a key refreshes its position.
 */
function setCache(key: string, value: MdxModule): void {
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  if (cache.size > CACHE_SIZE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
}

/**
 * Evaluate a compiled MDX function-body string.
 *
 * @param compiledCode Output of `compileMdx` (write-time).
 * @param cacheKey Optional cache key (e.g. `${post.id}:${post.updatedAt}`).
 *   When omitted, the content is evaluated fresh every call.
 * @returns The MDX content component; render as
 *   `<Content components={mdxComponents} />`.
 */
export async function renderMdx(
  compiledCode: string,
  cacheKey?: string,
): Promise<MdxModule> {
  if (cacheKey) {
    const hit = cache.get(cacheKey);
    if (hit) {
      // Refresh position (LRU).
      cache.delete(cacheKey);
      cache.set(cacheKey, hit);
      return hit;
    }
  }

  const mod = (await run(compiledCode, {
    ...runtime,
    baseUrl: import.meta.url,
  })) as MdxModule;

  if (cacheKey) setCache(cacheKey, mod);
  return mod;
}
