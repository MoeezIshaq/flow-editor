import type { JSONContent } from '@tiptap/core';

/** Export is rendered from the editor document, never re-parsed from markdown. An unknown node is an error, not a silent drop. */
export interface RenderOptions { diagrams?: Record<string, string> } // diagram source -> rendered svg
type Ctx = { doc: JSONContent; diagrams: Record<string, string> };
type NodeFn = (n: JSONContent, inner: string, ctx: Ctx) => string;
type MarkFn = (inner: string, attrs: Record<string, any>) => string;

export const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const wrap = (tag: string, attrs = '') => (_n: JSONContent, inner: string) => `<${tag}${attrs}>${inner}</${tag}>`;
const none: NodeFn = () => '';

/** Only web, mailto, anchor and relative URLs are allowed in exported links. */
export const safeUrl = (u: unknown): string => {
  const v = String(u ?? '').trim();
  return /^[a-z][a-z0-9+.-]*:/i.test(v) && !/^(https?|mailto):/i.test(v) ? '#' : v;
};
const SAFE_TAGS = new Set(['kbd', 'sup', 'sub', 'small', 'abbr', 'b', 'i', 'em', 'strong', 'code', 'br', 'del', 'ins', 's', 'q', 'cite', 'var', 'samp']);
const safeInlineHtml = (html: string): string => {
  const m = /^<(\/?)([a-zA-Z][\w-]*)/.exec(html);
  return m && SAFE_TAGS.has(m[2].toLowerCase()) ? `<${m[1]}${m[2].toLowerCase()}>` : ''; // attributes are dropped
};

export const DIAGRAM_LANGS = new Set(['mermaid', 'vega-lite', 'd2', 'dot', 'graphviz', 'ofk']);

export const NODE_RENDERERS: Record<string, NodeFn> = {
  doc: (_n, inner) => inner,
  text: (n) => esc(n.text),
  paragraph: wrap('p'),
  heading: (n, inner) => `<h${n.attrs?.level ?? 1}>${inner}</h${n.attrs?.level ?? 1}>`,
  blockquote: wrap('blockquote'),
  bulletList: wrap('ul'),
  orderedList: (n, inner) => `<ol${(n.attrs?.start ?? 1) > 1 ? ` start="${n.attrs?.start}"` : ''}>${inner}</ol>`,
  listItem: wrap('li'),
  taskList: wrap('ul', ' class="task-list"'),
  taskItem: (n, inner) => `<li><input type="checkbox"${n.attrs?.checked ? ' checked' : ''} disabled> ${inner}</li>`,
  codeBlock: (n, inner, ctx) => (DIAGRAM_LANGS.has(n.attrs?.language) && ctx.diagrams[textOf(n)] ? `<div class="diagram">${ctx.diagrams[textOf(n)]}</div>` : `<pre><code${n.attrs?.language ? ` class="language-${esc(n.attrs.language)}"` : ''}>${inner}</code></pre>`),
  horizontalRule: () => '<hr>',
  hardBreak: () => '<br>',
  table: (_n, inner) => `<table>${inner}</table>`,
  tableRow: wrap('tr'),
  tableHeader: wrap('th'),
  tableCell: wrap('td'),
  image: (n) => `<img src="${esc(n.attrs?.src)}" alt="${esc(n.attrs?.alt)}"${n.attrs?.width ? ` width="${n.attrs.width}"` : ''}>`,
  alert: (n, inner) => `<div class="alert alert-${String(n.attrs?.kind).toLowerCase()}"><div class="alert-title">${esc(n.attrs?.kind)}</div>${inner}</div>`,
  frontmatter: none,
  rawInlineHtml: (n) => safeInlineHtml(String(n.attrs?.html ?? '')),
  wikilink: (n) => `<span class="wikilink">${esc(n.attrs?.label || n.attrs?.target)}</span>`,
  embedChip: (n) => `<span class="embed">${esc(n.attrs?.label || n.attrs?.target)}</span>`,
  embedCard: (n) => `<div class="embed-card">${esc(n.attrs?.label || n.attrs?.target)}</div>`,
  hashtag: (n) => `<span class="hashtag">#${esc(n.attrs?.tag)}</span>`,
  reviewComment: none, // open review comments are never exported
  panels: (n) =>
    `<div class="panels">${(n.attrs?.panels ?? []).map((p: any) => `<div class="panel-card"><div class="panel-icon">${esc(p.icon)}</div><strong>${esc(p.title)}</strong><div>${esc(p.body)}</div></div>`).join('')}</div>`,
  toc: (n, _i, ctx) => {
    const items: string[] = [];
    walk(ctx.doc, (x) => { if (x.type === 'heading' && (x.attrs?.level ?? 1) <= (n.attrs?.level ?? 3)) items.push(`<div style="margin-left:${((x.attrs?.level ?? 1) - 1) * 14}px">${esc(textOf(x))}</div>`); });
    return `<nav class="toc">${items.join('')}</nav>`;
  },
  fileCard: (n) => `<div class="file-card"><a href="${esc(safeUrl(n.attrs?.path))}">${esc(n.attrs?.name || n.attrs?.path)}</a></div>`,
};

export const MARK_RENDERERS: Record<string, MarkFn> = {
  bold: (i) => `<strong>${i}</strong>`,
  italic: (i) => `<em>${i}</em>`,
  strike: (i) => `<s>${i}</s>`,
  code: (i) => `<code>${i}</code>`,
  underline: (i) => `<u>${i}</u>`,
  highlight: (i) => `<mark>${i}</mark>`,
  link: (i, a) => `<a href="${esc(safeUrl(a.href))}">${i}</a>`,
  textColor: (i, a) => `<span style="color: ${esc(a.color)}">${i}</span>`,
};

const textOf = (n: JSONContent): string => n.text ?? (n.content ?? []).map(textOf).join('');
function walk(n: JSONContent, f: (n: JSONContent) => void): void {
  f(n);
  (n.content ?? []).forEach((c) => walk(c, f));
}

export function renderHtml(doc: JSONContent, opts: RenderOptions = {}): string {
  const ctx: Ctx = { doc, diagrams: opts.diagrams ?? {} };
  const render = (n: JSONContent): string => {
    const fn = NODE_RENDERERS[n.type!];
    if (!fn) throw new Error(`Export: no renderer for node "${n.type}"`);
    let out = fn(n, (n.content ?? []).map(render).join(''), ctx);
    for (const m of n.marks ?? []) {
      const mf = MARK_RENDERERS[m.type];
      if (!mf) throw new Error(`Export: no renderer for mark "${m.type}"`);
      out = mf(out, m.attrs ?? {});
    }
    return out;
  };
  return render(doc);
}

/** Standalone HTML document with the light colour scheme. */
export function htmlDocument(title: string, body: string, baseHref?: string): string {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'; frame-src 'none'">${baseHref ? `<base href="${esc(baseHref)}">` : ''}<title>${esc(title)}</title><style>
body{font:16px/1.6 Inter,system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;color:#222}
table{border-collapse:collapse}th,td{border:1px solid #ddd;padding:6px 10px}pre{background:#f4f4f5;padding:12px;border-radius:6px;overflow:auto}
code{background:#f4f4f5;padding:1px 4px;border-radius:3px}.alert{border-left:4px solid #3b82f6;background:#eff6ff;padding:4px 14px;margin:1em 0}
.alert-tip{border-color:#22c55e;background:#f0fdf4}.alert-warning{border-color:#eab308;background:#fefce8}.alert-caution{border-color:#ef4444;background:#fef2f2}.alert-important{border-color:#a855f7;background:#faf5ff}
.alert-title{font-weight:600;font-size:12px}.panels{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px}.panel-card{border:1px solid #ddd;border-radius:8px;padding:12px}
img{max-width:100%}.task-list{list-style:none;padding-left:4px}
</style></head><body>${body}</body></html>`;
}
