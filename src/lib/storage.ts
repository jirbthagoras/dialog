import { createHash } from 'node:crypto';
import { mkdir, stat, unlink, writeFile } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { Readable } from 'node:stream';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import sharp from 'sharp';
import { db, media, UPLOADS_DIR } from '../db';
import type { NewMedia } from '../db/schema';

/**
 * Local filesystem storage for uploads + sharp image processing pipeline.
 *
 * Guarantees:
 *  - `sharp.concurrency(1)` globally — prevents RAM spikes on a 256 MB box.
 *  - EXIF auto-rotation, max width 1920px, WebP output (animated GIF →
 *    animated WebP).
 *  - Directory-traversal-proof path resolution for `GET /uploads/...`.
 */

// Prevent parallel image processing from spiking memory.
sharp.concurrency(1);

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_WIDTH = 1920;
export const WEBP_QUALITY = 82;

export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

export interface SavedUpload {
  id: string;
  url: string;
  markdown: string;
  width: number;
  height: number;
}

/* ── Helpers ──────────────────────────────────────────────────────────────── */

function dateBucket(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function isAnimatedGif(buffer: Buffer, mimeType: string): boolean {
  if (mimeType !== 'image/gif') return false;
  // Cheap check: more than one GIF frame block ("!" + 0xF9 graphic control ext).
  let count = 0;
  for (let i = 0; i < buffer.length - 1; i++) {
    if (buffer[i] === 0x21 && buffer[i + 1] === 0xf9) {
      if (++count > 1) return true;
    }
  }
  return false;
}

/* ── Public API ───────────────────────────────────────────────────────────── */

/**
 * Process and persist an uploaded image.
 *
 * @param buffer  Raw file bytes.
 * @param mimeType Declared MIME type (validated against the allowlist).
 * @param alt Optional alt text stored on the media row.
 */
export async function saveUpload(
  buffer: Buffer,
  mimeType: string,
  alt?: string,
): Promise<SavedUpload> {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new Error(`Unsupported image type: ${mimeType}`);
  }
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error(`File too large: ${(buffer.byteLength / 1024 / 1024).toFixed(1)} MB (max 15 MB)`);
  }

  const id = `m_${nanoid(10)}`;
  const bucket = dateBucket();
  const dir = join(UPLOADS_DIR, bucket);
  await mkdir(dir, { recursive: true });

  const filename = `${id}.webp`;
  const relativePath = `${bucket}/${filename}`;
  const absolutePath = join(UPLOADS_DIR, relativePath);

  const animated = isAnimatedGif(buffer, mimeType);

  const pipeline = sharp(buffer, { animated }).rotate();
  const meta = await pipeline.metadata();

  const out = await pipeline
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer({ resolveWithObject: true });

  // For animated images, sharp reports the stacked "filmstrip" height;
  // the display height is the per-frame height.
  const displayWidth = out.info.width;
  const displayHeight = animated && meta.pages && meta.pages > 1
    ? Math.round(out.info.height / meta.pages)
    : out.info.height;

  await writeFile(absolutePath, out.data);

  const row: NewMedia = {
    id,
    filename,
    relativePath,
    mimeType: 'image/webp',
    sizeBytes: out.info.size,
    width: displayWidth,
    height: displayHeight,
    altText: alt ?? null,
    createdAt: Date.now(),
  };
  db.insert(media).values(row).run();

  const url = `/uploads/${relativePath}`;
  return {
    id,
    url,
    markdown: `![${alt ?? ''}](${url})`,
    width: displayWidth ?? 0,
    height: displayHeight ?? 0,
  };
}

/**
 * Delete an upload by its DB id: removes the file and the media row.
 */
export async function deleteUpload(id: string): Promise<boolean> {
  const row = db.select().from(media).where(eq(media.id, id)).get();
  if (!row) return false;
  const absolutePath = join(UPLOADS_DIR, row.relativePath);
  try {
    await unlink(absolutePath);
  } catch {
    // File already gone — still drop the row.
  }
  db.delete(media).where(eq(media.id, id)).run();
  return true;
}

/* ── Safe path resolution for GET /uploads/[...path] ─────────────────────── */

export interface ResolvedUpload {
  absolutePath: string;
  mimeType: string;
  size: number;
}

const MIME_BY_EXT: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

/**
 * Resolve a URL path like `2026/12/abc.webp` to an absolute file inside
 * `UPLOADS_DIR`, rejecting directory traversal and anything that escapes
 * the uploads root.
 *
 * @returns `null` when the path is invalid or the file does not exist.
 */
export async function resolveUpload(urlPath: string): Promise<ResolvedUpload | null> {
  if (!urlPath || urlPath.includes('\0')) return null;

  // Strip leading slashes, decode URI segments, normalize.
  const clean = normalize(decodeURIComponent(urlPath).replace(/^[/\\]+/, ''));
  if (clean.startsWith('..') || clean.includes(`..${sep}`)) return null;

  const absolutePath = resolve(UPLOADS_DIR, clean);
  if (!absolutePath.startsWith(resolve(UPLOADS_DIR) + sep)) return null;

  const ext = extname(absolutePath).toLowerCase();
  const mimeType = MIME_BY_EXT[ext];
  if (!mimeType) return null;

  const fileStat = await stat(absolutePath).catch(() => null);
  if (!fileStat?.isFile()) return null;

  return { absolutePath, mimeType, size: fileStat.size };
}

/** Create a Web ReadableStream for a file (for Astro Response). */
export function streamUpload(absolutePath: string): ReadableStream<Uint8Array> {
  const nodeStream = createReadStream(absolutePath);
  return Readable.toWeb(nodeStream) as ReadableStream<Uint8Array>;
}

/* ── Integrity helper (debug) ─────────────────────────────────────────────── */

/** SHA-256 of a buffer — handy for tests. */
export function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}
