import { posix as p } from 'path';
import { slugify } from './text';

/** Applies `fn` only to text outside code spans/fences and outside bare URLs. */
function outsideCode(md: string, fn: (s: string) => string): string {
  const re = /^(```|~~~)[^\n]*\n[\s\S]*?^\1[ \t]*$|`[^`\n]*`/gm;
  let out = '', last = 0;
  for (const m of md.matchAll(re)) {
    out += fn(md.slice(last, m.index)) + m[0];
    last = m.index! + m[0].length;
  }
  return out + fn(md.slice(last));
}

const isUrl = (t: string) => /^[a-z][a-z0-9+.-]*:|^\/\//i.test(t);
const rel = (fromDir: string, to: string) => {
  const r = p.relative(fromDir, to);
  return r.startsWith('.') ? r : r;
};
const stem = (x: string) => p.basename(x).replace(/\.(md|markdown)$/i, '');

export interface RenameOp { doc: string; from: string; to: string; docMoved?: boolean; allPaths?: string[] }

/** Rewrites links in `md` after `from` was moved/renamed to `to` (or after `doc` itself moved). */
export function rewriteLinksForRename(md: string, op: RenameOp): string {
  const oldDir = p.dirname(op.docMoved ? op.from : op.doc);
  const newDir = p.dirname(op.docMoved ? op.to : op.doc);
  return outsideCode(md, (seg) => {
    let out = seg.replace(/(?<!!)(\[[^\]\n]*\]\()(<?)([^)\s>#]+)(#[^)\s>]*)?(>?\))/g, (all, open, lt, target, hash = '', close) => {
      if (isUrl(target) || !/\.(md|markdown)$/i.test(target)) return all;
      const resolved = p.normalize(p.join(oldDir, decodeURI(target)));
      if (op.docMoved) {
        if (oldDir === newDir) return all;
        const next = rel(newDir, resolved);
        return `${open}${lt}${next}${hash}${close}`;
      }
      if (resolved !== op.from) return all;
      let next = rel(newDir, op.to);
      if (target.startsWith('./') && !next.startsWith('.')) next = './' + next;
      return `${open}${lt}${next}${hash}${close}`;
    });
    if (!op.docMoved && stem(op.from) !== stem(op.to)) {
      out = out.replace(/(!?\[\[)([^\]|#\n]+)((?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\])/g, (all, open, target, tail) =>
        target.trim().toLowerCase().replace(/\.(md|markdown)$/i, '') === stem(op.from).toLowerCase() ? `${open}${stem(op.to)}${tail}` : all);
    }
    return out;
  });
}

/** After a heading was renamed in `target`, fix links that pointed at its old anchor. */
export function repairHeadingRename(md: string, o: { target: string; doc: string; oldSlug: string; newText: string }): string {
  const newSlug = slugify(o.newText);
  return outsideCode(md, (seg) => {
    let out = seg.replace(/(?<!!)(\[[^\]\n]*\]\()(<?)([^)\s>#]+)#([^)\s>]+)(>?\))/g, (all, open, lt, target, hash, close) =>
      !isUrl(target) && p.normalize(p.join(p.dirname(o.doc), target)) === o.target && hash === o.oldSlug ? `${open}${lt}${target}#${newSlug}${close}` : all);
    out = out.replace(/(!?\[\[)([^\]|#\n]+)#([^\]|\n]+)((?:\|[^\]\n]*)?\]\])/g, (all, open, target, heading, tail) =>
      stem(o.target).toLowerCase() === target.trim().toLowerCase() && slugify(heading) === o.oldSlug ? `${open}${target}#${o.newText}${tail}` : all);
    return out;
  });
}
