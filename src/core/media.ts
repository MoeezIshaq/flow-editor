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
