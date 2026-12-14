import { posix as p } from 'path';
import type { Note } from './parseNote';
import { slugify } from './text';

export interface BrokenLink { from: string; target: string; heading?: string; reason: 'missing-file' | 'missing-heading'; line: number }

const stem = (path: string) => p.basename(path).replace(/\.(md|markdown)$/i, '');
const sharedPrefix = (a: string, b: string) => {
  const x = p.dirname(a).split('/'), y = p.dirname(b).split('/');
  let i = 0;
  while (i < x.length && i < y.length && x[i] === y[i]) i++;
  return i;
};

/** Which note `[[name]]` means: nearest to the linking note wins on ambiguity. */
export function resolveNote(target: string, fromPath: string, allPaths: string[]): string | null {
  return candidates(target, allPaths).sort((a, b) => sharedPrefix(b, fromPath) - sharedPrefix(a, fromPath) || a.localeCompare(b))[0] ?? null;
}

function candidates(target: string, allPaths: string[]): string[] {
  const t = target.replace(/\.(md|markdown)$/i, '').toLowerCase();
  return allPaths.filter((x) => {
    const noExt = x.replace(/\.(md|markdown)$/i, '').toLowerCase();
    return t.includes('/') ? noExt === t || noExt.endsWith('/' + t) : stem(x).toLowerCase() === t;
  });
}

export interface Graph {
  backlinks: Record<string, string[]>;
  outgoing: Record<string, string[]>;
  broken: BrokenLink[];
  orphans: string[];
  ambiguous: { from: string; target: string; candidates: string[] }[];
  tagIndex: Record<string, string[]>;
}

export function buildGraph(notes: Note[]): Graph {
  const paths = notes.map((n) => n.path);
  const byPath = new Map(notes.map((n) => [n.path, n]));
  const g: Graph = { backlinks: {}, outgoing: {}, broken: [], orphans: [], ambiguous: [], tagIndex: {} };
  for (const n of notes) {
    for (const t of n.tags) (g.tagIndex[t] ??= []).push(n.path);
    for (const l of n.links) {
      let dest: string | null;
      if (l.type === 'markdown') {
        const joined = p.normalize(p.join(p.dirname(n.path), l.target));
        dest = paths.includes(joined) ? joined : null;
      } else {
        const c = candidates(l.target, paths);
        if (c.length > 1) g.ambiguous.push({ from: n.path, target: l.target, candidates: c });
        dest = resolveNote(l.target, n.path, paths);
      }
      if (!dest) { g.broken.push({ from: n.path, target: l.target, reason: 'missing-file', line: l.line }); continue; }
      if (l.heading) {
        const slug = slugify(l.heading);
        if (!byPath.get(dest)!.headings.some((h) => h.slug === slug)) g.broken.push({ from: n.path, target: l.target, heading: l.heading, reason: 'missing-heading', line: l.line });
      }
      if (dest === n.path) continue;
      (g.outgoing[n.path] ??= []).includes(dest) || g.outgoing[n.path].push(dest);
      (g.backlinks[dest] ??= []).includes(n.path) || g.backlinks[dest].push(n.path);
    }
  }
  for (const k of Object.keys(g.backlinks)) g.backlinks[k].sort();
  g.orphans = paths.filter((x) => !g.outgoing[x]?.length && !g.backlinks[x]?.length).sort();
  return g;
}
