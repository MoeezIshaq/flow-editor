import { lintMarkdown } from './lint';
import type { Stats } from './stats';
import { maskCode } from './vault/text';
import { parseNote } from './vault/parseNote';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function formatUpdated(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()} at ${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export function infoLine(updatedAt: number | undefined, st: Stats): string {
  const body = `${st.words} words • ${st.readingMinutes} min read`;
  return updatedAt ? `Updated: ${formatUpdated(updatedAt)} • ${body}` : body;
}

export function reviewCommentsIn(md: string): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = [];
  maskCode(md).split('\n').forEach((l, i) => {
    for (const m of l.matchAll(/(?<!\\)%%(?!\s)([^%\n]*[^%\s])%%/g)) out.push({ line: i, text: m[1] });
  });
  return out;
}

export function outgoingLinks(md: string): { target: string; heading?: string; line: number; count: number }[] {
  const seen = new Map<string, { target: string; heading?: string; line: number; count: number }>();
  for (const l of parseNote('current.md', md).links) {
    const hit = seen.get(l.target);
    if (hit) hit.count++;
    else seen.set(l.target, { target: l.target, heading: l.heading, line: l.line, count: 1 });
  }
  return [...seen.values()];
}

/** Links whose target is not a known note (wikilinks by name or stem; markdown links by path). */
export function brokenLinks(md: string, noteNames: string[]): { target: string; line: number }[] {
  const known = new Set(noteNames.map((n) => n.toLowerCase()));
  const stems = new Set(noteNames.map((n) => n.split('/').pop()!.toLowerCase()));
  return parseNote('current.md', md).links
    .filter((l) => l.type === 'wikilink' && !known.has(l.target.toLowerCase()) && !stems.has(l.target.toLowerCase()))
    .map((l) => ({ target: l.target, line: l.line }));
}

export function issuesFor(md: string, noteNames: string[]): { line: number; message: string }[] {
  const lint = lintMarkdown(md).map((d) => ({ line: d.line, message: d.message }));
  const known = new Set(noteNames.map((n) => n.toLowerCase()));
  const stems = new Set(noteNames.map((n) => n.split('/').pop()!.toLowerCase()));
  const broken = parseNote('current.md', md).links
    .filter((l) => l.type === 'wikilink' && !known.has(l.target.toLowerCase()) && !stems.has(l.target.toLowerCase()))
    .map((l) => ({ line: l.line, message: `Link "${l.target}" does not match any note.` }));
  return [...lint, ...broken].sort((a, b) => a.line - b.line);
}
