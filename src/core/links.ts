import { posix as p } from 'path';
import { resolveNote } from './vault/graph';

const safe = (fn: (s: string) => string, s: string) => { try { return fn(s); } catch { return s; } };

export type LinkTarget =
  | { kind: 'url'; url: string }
  | { kind: 'file'; path: string; heading?: string }
  | { kind: 'anchor'; heading: string }
  | { kind: 'missing'; target: string }
  | { kind: 'blocked' };

/** Decides what a clicked link means. Only http(s)/mailto leave the editor; other schemes are blocked. */
export function resolveLinkTarget(raw: string, fromPath: string, allPaths: string[]): LinkTarget {
  const t = raw.trim();
  if (/^(https?|mailto):/i.test(t)) return { kind: 'url', url: t };
  if (/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^[a-z]:[\\/]/i.test(t)) return { kind: 'blocked' };
  if (t.startsWith('#')) return { kind: 'anchor', heading: safe(decodeURIComponent, t.slice(1)) };

  const wiki = /^\[\[([^\]|#]+)(?:#([^\]|]+))?(?:\|[^\]]*)?\]\]$/.exec(t);
  if (wiki) {
    const path = resolveNote(wiki[1].trim(), fromPath, allPaths);
    return path ? { kind: 'file', path, ...(wiki[2] ? { heading: wiki[2].trim() } : {}) } : { kind: 'missing', target: wiki[1].trim() };
  }
  const [file, heading] = t.split('#');
  const path = p.normalize(p.join(p.dirname(fromPath), safe(decodeURI, file)));
  return allPaths.includes(path) || !/\.(md|markdown)$/i.test(path) ? { kind: 'file', path, ...(heading ? { heading } : {}) } : { kind: 'missing', target: t };
}
