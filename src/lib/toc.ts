/**
 * Extract the table of contents from compiled MDX heading ids
 * (rehype-slug already injected them at write time).
 */
export interface TocEntry {
  id: string;
  text: string;
  depth: number;
}

/** Pull `id="..."` + text from h2/h3 tags in the compiled output. */
export function extractToc(compiledCode: string): TocEntry[] {
  const entries: TocEntry[] = [];
  const seen = new Set<string>();

  // Match JSX headings like _jsx(_components.h2, { id: "slug", children: "Text" })
  // and plain HTML `<h2 id="slug">Text</h2>` shapes.
  const jsxPattern =
    /_jsxs?\(\s*_components\.h([23])[^)]*?id:\s*"([^"]+)"[\s\S]*?children:\s*("(?:[^"\\]|\\.)*"|\[[\s\S]*?\])/g;
  let match: RegExpExecArray | null;
  while ((match = jsxPattern.exec(compiledCode))) {
    const depth = Number(match[1]);
    const id = match[2]!;
    if (seen.has(id)) continue;
    seen.add(id);
    entries.push({ id, text: cleanHeadingText(match[3]!), depth });
  }

  if (entries.length === 0) {
    const htmlPattern = /<h([23])[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/h\1>/g;
    while ((match = htmlPattern.exec(compiledCode))) {
      const depth = Number(match[1]);
      const id = match[2]!;
      if (seen.has(id)) continue;
      seen.add(id);
      entries.push({ id, text: cleanHeadingText(match[3]!), depth });
    }
  }

  return entries;
}

function cleanHeadingText(raw: string): string {
  return raw
    .replace(/^"|"$/g, '')
    .replace(/\\"/g, '"')
    .replace(/\\n/g, ' ')
    .replace(/_components\.[a-z0-9]+/g, '')
    .replace(/[{}[\],]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
