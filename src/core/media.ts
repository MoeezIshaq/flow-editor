import { posix as path } from 'path';

export type MediaMode = 'sameNameFolder' | 'relativeToDocument' | 'workspaceFolder';

export function resolveMediaDir(o: { mode: MediaMode; docPath: string; workspace: string; mediaPath: string }): string {
  const dir = path.dirname(o.docPath);
  switch (o.mode) {
    case 'sameNameFolder':
      return path.join(dir, path.basename(o.docPath, path.extname(o.docPath)));
    case 'relativeToDocument':
      return path.join(dir, o.mediaPath);
    case 'workspaceFolder':
      return path.join(o.workspace, o.mediaPath);
  }
}

/** Space-safe file names: keep letters, digits, dot, dash, underscore. */
export function safeFileName(name: string): string {
  return name.replace(/[^\w.\-]+/g, '-').replace(/-+/g, '-').replace(/-\./g, '.').replace(/^-|-(?=\.[^.]*$)/g, '');
}

/** Markdown-friendly path from a document to an image file. */
export function relativeMediaPath(docPath: string, imagePath: string): string {
  return path.relative(path.dirname(docPath), imagePath);
}

/** `name`, or `name-1`, `name-2`... so existing files are never overwritten. */
export function uniqueName(name: string, taken: Set<string>): string {
  if (!taken.has(name)) return name;
  const ext = path.extname(name);
  const stem = path.basename(name, ext);
  for (let i = 1; ; i++) if (!taken.has(`${stem}-${i}${ext}`)) return `${stem}-${i}${ext}`;
}

export const OVERSIZE_BYTES = 2 * 1024 * 1024;
export const isOversize = (bytes: number) => bytes > OVERSIZE_BYTES;
