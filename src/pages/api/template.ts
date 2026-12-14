import type { APIRoute } from 'astro';
import { BLOG_TEMPLATE, BLOG_TEMPLATE_FILENAME } from '../../lib/mdx-template';

export const prerender = false;

export const GET: APIRoute = () => {
  return new Response(BLOG_TEMPLATE, {
    status: 200,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': `attachment; filename="${BLOG_TEMPLATE_FILENAME}"`,
      'Cache-Control': 'private, no-store',
    },
  });
};
