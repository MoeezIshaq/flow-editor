import { posix as p } from 'path';
import { slugify } from './text';
import { resolveNote } from './graph';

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
const rel = (fromDir: string, to: string) => encodeURI(p.relative(fromDir, to));
const stem = (x: string) => p.basename(x).replace(/\.(md|markdown)$/i, '');

export interface RenameOp { doc: string; from: string; to: string; docMoved?: boolean; allPaths?: string[] }
export interface Move { from: string; to: string }

/** A rename event may be a folder: one move per note it contains. Plain files pass through. */
export function expandRename(from: string, to: string, allPaths: string[]): Move[] {
  if (allPaths.includes(from) || /\.(md|markdown)$/i.test(from)) return [{ from, to }];
  return allPaths.filter((x) => x.startsWith(from + '/')).map((x) => ({ from: x, to: to + x.slice(from.length) }));
}

/**
 * Rewrites the links of `doc` (its path before the moves) after `moves` happened.
 * Markdown links are re-relativised; wikilinks change only when they resolved to a moved note.
 */
export function rewriteLinksForMoves(md: string, doc: string, moves: Move[], allPaths?: string[]): string {
  const map = new Map(moves.map((m) => [m.from, m.to]));
  const moved = (x: string) => map.get(x) ?? x;
  const oldDir = p.dirname(doc);
  const newDir = p.dirname(moved(doc));
  const after = allPaths?.map(moved);
  const unique = (name: string) => (after ? after.filter((x) => stem(x).toLowerCase() === name.toLowerCase()).length === 1 : true);
  const noExt = (x: string) => x.replace(/\.(md|markdown)$/i, '');

  return outsideCode(md, (seg) => {
    let out = seg.replace(/(?<!!)(\[[^\]\n]*\]\()(<?)([^)\s>#]+)(#[^)\s>]*)?(>?(?:\s+(?:"[^"]*"|'[^']*'))?\))/g, (all, open, lt, target, hash = '', close) => {
      if (isUrl(target) || !/\.(md|markdown)$/i.test(target)) return all;
      const resolved = p.normalize(p.join(oldDir, decodeURI(target)));
      const dest = moved(resolved);
      if (dest === resolved && oldDir === newDir) return all;
      let next = rel(newDir, dest);
      if (target.startsWith('./') && !next.startsWith('.')) next = './' + next;
      return `${open}${lt}${next}${hash}${close}`;
    });
    out = out.replace(/(!?\[\[)([^\]|#\n]+)((?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\])/g, (all, open, target, tail) => {
      const t = target.trim();
      const hit = allPaths
        ? resolveNote(t, doc, allPaths)
        : moves.find((m) => noExt(t).toLowerCase() === stem(m.from).toLowerCase() || noExt(m.from).toLowerCase().endsWith('/' + noExt(t).toLowerCase()))?.from ?? null;
      if (!hit || !map.has(hit)) return all;
      const to = map.get(hit)!;
      if (t.includes('/')) return `${open}${noExt(to)}${tail}`;
      if (stem(to).toLowerCase() === stem(hit).toLowerCase() && unique(stem(to))) return all;
      return `${open}${unique(stem(to)) ? stem(to) : noExt(to)}${tail}`;
    });
    return out;
  });
}

/** Single-rename convenience wrapper. `doc` is the note's current path unless `docMoved` (then it is `from`). */
export function rewriteLinksForRename(md: string, op: RenameOp): string {
  return rewriteLinksForMoves(md, op.docMoved ? op.from : op.doc, [{ from: op.from, to: op.to }], op.allPaths);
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

/** Headings renamed in place between two versions of a note. Only when the heading count is unchanged, so positions are unambiguous. */
export function detectHeadingRenames(
  before: { text: string; slug: string }[],
  after: { text: string; slug: string }[],
): { oldSlug: string; newText: string }[] {
  if (before.length !== after.length) return [];
  const oldSlugs = new Set(before.map((b) => b.slug));
  if (before.some((b, i) => b.slug !== after[i].slug && oldSlugs.has(after[i].slug))) return []; // reordered or swapped: ambiguous
  return before.flatMap((b, i) => (b.slug !== after[i].slug ? [{ oldSlug: b.slug, newText: after[i].text }] : []));
}
