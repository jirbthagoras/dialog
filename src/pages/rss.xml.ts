import type { APIRoute } from 'astro';
import { getFeedPosts } from '../lib/queries';
import { publicOrigin } from '../lib/site';

export const prerender = false;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Minimal HTML→text for log descriptions (raw MDX is not HTML-safe). */
function mdxToPlainText(rawMdx: string): string {
  return rawMdx
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/~~~[\s\S]*?~~~/g, ' ')
    .replace(/<\/?[A-Za-z][^>]*>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>~|-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * GET /rss.xml — combined RSS 2.0 feed of published essays and logs.
 */
export const GET: APIRoute = async ({ request, url }) => {
  const site = publicOrigin(request, url);
  const items = getFeedPosts(30);

  const entries = items
    .map((post) => {
      const isEssay = post.kind === 'blog';
      const link = isEssay ? `${site}/blog/${post.slug}` : `${site}/log/${post.id}`;
      const title = isEssay
        ? (post.title ?? 'Untitled essay')
        : (post.title ?? `Log · ${new Date(post.createdAt).toISOString().slice(0, 10)}`);
      const description = isEssay
        ? (post.summary ?? mdxToPlainText(post.rawMdx).slice(0, 280))
        : mdxToPlainText(post.rawMdx).slice(0, 280);
      const tags = JSON.parse(post.tags) as string[];

      const categoryXml = tags
        .map((t) => `      <category>${escapeXml(t)}</category>`)
        .join('\n');

      return `    <item>
      <title>${escapeXml(title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${new Date(post.createdAt).toUTCString()}</pubDate>
      <description>${escapeXml(description)}</description>
${categoryXml}
    </item>`;
    })
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>The Daily Mind</title>
    <link>${escapeXml(site)}</link>
    <description>Raw logs, half-baked thoughts, and long-form MDX essays from the homelab.</description>
    <language>en</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
    <atom:link href="${escapeXml(`${site}/rss.xml`)}" rel="self" type="application/rss+xml" />
${entries}
  </channel>
</rss>`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=600',
    },
  });
};
