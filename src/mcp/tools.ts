import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from 'fs';
import { dump, load } from 'js-yaml';
import { dirname, isAbsolute, relative, resolve, sep } from 'path';
import { lintMarkdown } from '../core/lint';
import { syntaxDocs } from '../core/syntaxRegistry';
import { maskCode } from '../core/vault/text';
import { searchNotes } from '../core/vault/search';
import type { GraphJson } from '../core/vault/store';
import type { Note } from '../core/vault/parseNote';

export interface ToolContext { root: string; storeDir: string }

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;

/** Tools for external agents. Read-mostly, no network, no model calls; every path is confined to the vault root. */
export function createTools(ctx: ToolContext) {
  const graph = () => readJson<GraphJson>(resolve(ctx.storeDir, 'graph.json'));
  const bodies = () => readJson<{ documents: Record<string, { body: string }> }>(resolve(ctx.storeDir, 'search.json')).documents;

  /** Resolves a vault-relative markdown path. Lexical and symlink-aware: nothing may resolve outside the vault root. */
  const safePath = (p: string): string => {
    const abs = resolve(ctx.root, p);
    const rel = relative(ctx.root, abs);
    if (rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel)) throw new Error(`Path is outside the vault: ${p}`);
    if (!/\.(md|markdown)$/i.test(p)) throw new Error('Only markdown (.md) files are allowed.');
    const realRoot = realpathSync(ctx.root);
    let probe = abs;
    while (!existsSync(probe)) probe = dirname(probe); // deepest existing ancestor (the file itself if it exists)
    const real = realpathSync(probe);
    if (real !== realRoot && !real.startsWith(realRoot + sep)) throw new Error(`Path is outside the vault (symlink): ${p}`);
    return abs;
  };

  const asNote = (path: string, d: GraphJson['documents'][string]): Note => ({
    path, title: d.title, properties: d.properties, tags: new Set(d.tags), links: [],
    headings: d.headings.map((text) => ({ text, slug: text.toLowerCase() })),
  });

  return {
    async flow_get_vault_overview(_: object) {
      const g = graph();
      const topTags = Object.entries(g.tagIndex).map(([tag, paths]) => ({ tag, count: paths.length })).sort((a, b) => b.count - a.count).slice(0, 10);
      return { ...g.meta, topTags };
    },

    async flow_find_docs(a: { query: string; tag?: string }) {
      const g = graph();
      const notes = Object.entries(g.documents).map(([p, d]) => asNote(p, d));
      const raw = bodies();
      const b = Object.fromEntries(Object.entries(raw).map(([p, v]) => [p, v.body]));
      return searchNotes(notes, b, `${a.query} ${a.tag ? `tag:${a.tag}` : ''}`).map((h) => ({ ...h, title: g.documents[h.path].title }));
    },

    async flow_get_doc(a: { path: string }) {
      return { path: a.path, content: readFileSync(safePath(a.path), 'utf8') };
    },

    async flow_get_related(a: { path: string; hops?: number; direction?: 'around' | 'incoming' }) {
      const g = graph();
      const hops = Math.max(1, Math.min(3, a.hops ?? 1));
      const seen = new Map<string, number>([[a.path, 0]]);
      let frontier = [a.path];
      for (let h = 1; h <= hops; h++) {
        const next: string[] = [];
        for (const p of frontier) {
          const d = g.documents[p];
          if (!d) continue;
          for (const n of a.direction === 'incoming' ? d.incoming : [...d.outgoing, ...d.incoming]) {
            if (!seen.has(n)) { seen.set(n, h); next.push(n); }
          }
        }
        frontier = next;
      }
      seen.delete(a.path);
      return [...seen].map(([path, distance]) => ({ path, distance, title: g.documents[path]?.title })).sort((x, y) => x.distance - y.distance || x.path.localeCompare(y.path));
    },

    async flow_find_issues(a: { kind: 'broken_links' | 'isolated_docs' }) {
      const g = graph();
      return a.kind === 'broken_links' ? g.brokenLinks : g.orphans;
    },

    async flow_get_review_comments(a: { path?: string }) {
      const out: { path: string; line: number; text: string }[] = [];
      for (const [path, { body }] of Object.entries(bodies())) {
        if (a.path && a.path !== path) continue;
        maskCode(body).split('\n').forEach((line, i) => {
          for (const m of line.matchAll(/(?<!\\)%%(?!\s)([^%\n]*[^%\s])%%/g)) out.push({ path, line: i + 1, text: m[1] });
        });
      }
      return out;
    },

    async flow_validate(a: { markdown: string }) {
      return lintMarkdown(a.markdown);
    },

    async flow_get_syntax(_: object) {
      return syntaxDocs();
    },

    async flow_update_frontmatter(a: { path: string; set?: Record<string, unknown>; add_tags?: string[] }) {
      const abs = safePath(a.path);
      const text = readFileSync(abs, 'utf8');
      const eol = text.includes('\r\n') ? '\r\n' : '\n';
      const m = /^---\r?\n(?:([\s\S]*?)\r?\n)?---[ \t]*(?:\r?\n|$)/.exec(text);
      let props: Record<string, unknown> = {};
      if (m?.[1]) {
        const y = load(m[1]);
        if (y && typeof y === 'object' && !Array.isArray(y)) props = y as Record<string, unknown>;
      }
      Object.assign(props, a.set ?? {});
      if (a.add_tags?.length) {
        const cur = Array.isArray(props.tags) ? props.tags.map(String) : props.tags ? [String(props.tags)] : [];
        props.tags = [...new Set([...cur, ...a.add_tags])];
      }
      const body = m ? text.slice(m[0].length) : text;
      const out = `---\n${dump(props).trimEnd()}\n---\n${m ? '' : '\n'}${body}`.replace(/\r?\n/g, eol);
      const tmp = `${abs}.${process.pid}.tmp`;
      writeFileSync(tmp, out);
      renameSync(tmp, abs); // atomic: a crash never leaves a half-written note
      return { path: a.path, properties: props };
    },

    async flow_create_note(a: { path: string; title?: string; template?: string }) {
      const abs = safePath(a.path);
      if (existsSync(abs)) throw new Error(`Note already exists: ${a.path}`);
      mkdirSync(dirname(abs), { recursive: true });
      const title = a.title ?? a.path.replace(/\.(md|markdown)$/i, '').split('/').pop()!;
      writeFileSync(abs, (a.template ?? '# {{title}}\n').replace(/\{\{title\}\}/g, title), { flag: 'wx' });
      return { created: a.path };
    },
  };
}
