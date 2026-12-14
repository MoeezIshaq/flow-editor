import { load } from 'js-yaml';
import { isLocalMd, maskCode, slugify, stripDot } from './text';

export interface NoteLink { type: 'wikilink' | 'markdown'; target: string; heading?: string; line: number }
export interface Note {
  path: string;
  title: string;
  properties: Record<string, unknown>;
  tags: Set<string>;
  links: NoteLink[];
  headings: { text: string; slug: string }[];
}

export function parseNote(path: string, source: string): Note {
  const raw = source.replace(/\r\n/g, '\n');
  let properties: Record<string, unknown> = {};
  let body = raw;
  const fm = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(raw);
  if (fm) {
    try {
      const y = load(fm[1]);
      if (y && typeof y === 'object') properties = y as Record<string, unknown>;
    } catch { /* invalid yaml: treat as no properties */ }
    body = ' '.repeat(fm[0].length - (fm[0].match(/\n/g)?.length ?? 0)) + '\n'.repeat(fm[0].match(/\n/g)?.length ?? 0) + raw.slice(fm[0].length);
  }
  const code = maskCode(body);

  const tags = new Set<string>();
  const fmTags = properties.tags;
  for (const t of Array.isArray(fmTags) ? fmTags : typeof fmTags === 'string' ? fmTags.split(/[,\s]+/) : []) if (t) tags.add(String(t).replace(/^#/, ''));
  for (const m of code.matchAll(/(?<![\w&/])#([A-Za-z][\w-]*(?:\/[\w-]+)*)/g)) tags.add(m[1]);

  const links: NoteLink[] = [];
  const lineOf = (i: number) => code.slice(0, i).split('\n').length - 1;
  const found: (NoteLink & { at: number })[] = [];
  for (const m of code.matchAll(/!?\[\[([^\]|#\n]+)(?:#([^\]|\n]+))?(?:\|[^\]\n]*)?\]\]/g)) {
    found.push({ type: 'wikilink', target: m[1].trim(), heading: m[2]?.trim(), line: lineOf(m.index!), at: m.index! });
  }
  for (const m of code.matchAll(/(?<!!)\[[^\]\n]*\]\(<?([^)\s>#]+)(?:#([^)\s>]+))?>?(?:\s+(?:"[^"]*"|'[^']*'))?\)/g)) {
    if (isLocalMd(m[1])) found.push({ type: 'markdown', target: stripDot(decodeURI(m[1])), heading: m[2], line: lineOf(m.index!), at: m.index! });
  }
  found.sort((a, b) => a.at - b.at).forEach(({ at: _at, ...l }) => links.push(l.heading === undefined ? { type: l.type, target: l.target, line: l.line } : l));

  const headings = [...code.matchAll(/^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/gm)].map((m) => ({ text: m[1], slug: slugify(m[1]) }));
  const base = path.split('/').pop()!.replace(/\.(md|markdown)$/i, '');
  const title = (typeof properties.title === 'string' && properties.title) || headings[0]?.text || base;
  return { path, title, properties, tags, links, headings };
}
