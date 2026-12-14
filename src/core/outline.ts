export interface OutlineItem { level: number; text: string; line: number }

export function outline(markdown: string, maxDepth = 3): OutlineItem[] {
  const items: OutlineItem[] = [];
  let fence: string | null = null;
  markdown.split(/\r?\n/).forEach((line, i) => {
    const f = /^(```|~~~)/.exec(line);
    if (f) fence = fence === null ? f[1] : fence === f[1] ? null : fence;
    if (fence !== null || f) return;
    const m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (m && m[1].length <= maxDepth) items.push({ level: m[1].length, text: m[2], line: i });
  });
  return items;
}

/** Headings for a ```toc fence: same shape as the outline, limited to `level`. */
export const computeToc = outline;
