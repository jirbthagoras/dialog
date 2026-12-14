/**
 * Editorial date formatting per the Stitch design.
 *  - Essays / datelines: `2026-12-11`
 *  - Logs:                `2026-12-13 08:14`
 */

/** `2026-12-11` */
export function formatDate(ts: number): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** `2026-12-13 08:14` */
export function formatDateTime(ts: number): string {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatDate(ts)} ${hh}:${mm}`;
}

/** `2026 · December` (for archive groups) */
export function formatMonthLabel(ts: number): string {
  return new Date(ts).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
  });
}
