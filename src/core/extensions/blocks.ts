import { Node } from '@tiptap/core';

export interface PanelCell { icon: string; title: string; body: string }

const ICON = /^(:icon\[[^\]]+\]:|:[A-Za-z0-9_-]+:)/;

export function parsePanelCell(cell: string): PanelCell {
  const parts = cell.trim().split(/<br\s*\/?>/i);
  const icon = ICON.test(parts[0] ?? '') ? parts.shift()!.trim() : '';
  return { icon, title: (parts.shift() ?? '').trim(), body: parts.join('<br>').trim() };
}

const cellText = (c: PanelCell) => [c.icon, c.title, c.body].filter((p, i) => i === 0 ? p : true).filter(Boolean).join('<br>');

/** `::: panels` + one-row table + `:::` as 2-4 cards. */
export const Panels = Node.create({
  name: 'panels',
  group: 'block',
  atom: true,
  addAttributes() {
    return { panels: { default: [] as PanelCell[] } };
  },
  parseHTML() {
    return [{ tag: 'div[data-panels]' }];
  },
  renderHTML({ node }) {
    const cards = (node.attrs.panels as PanelCell[]).map((p) => ['div', { class: 'panel-card' }, ['div', { class: 'panel-icon' }, p.icon], ['strong', {}, p.title], ['div', {}, p.body]]);
    return ['div', { 'data-panels': '', class: 'panels' }, ...cards];
  },
  markdownTokenizer: {
    name: 'panels',
    level: 'block',
    start: (src: string) => src.search(/^:::\s*panels/m),
    tokenize(src: string) {
      const m = /^:::[ \t]*panels[ \t]*\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(src);
      if (!m) return undefined;
      const row = m[1].split('\n').find((l) => l.trim().startsWith('|') && !/^\|[\s:|-]+\|?$/.test(l.trim()));
      const cells = row ? row.trim().replace(/^\||\|$/g, '').split('|') : [];
      return { type: 'panels', raw: m[0], panels: cells.map(parsePanelCell) } as any;
    },
  },
  parseMarkdown: (token: any, h: any) => h.createNode('panels', { panels: token.panels }),
  renderMarkdown: (node: any) => {
    const cells = (node.attrs.panels as PanelCell[]).map((c) => cellText(c));
    return ['::: panels', `| ${cells.join(' | ')} |`, `| ${cells.map(() => '---').join(' | ')} |`, ':::'].join('\n');
  },
});

/** ```toc fence with optional `level: N`; the list itself is computed at render time. */
export const Toc = Node.create({
  name: 'toc',
  group: 'block',
  atom: true,
  addAttributes() {
    return { level: { default: 3 } };
  },
  parseHTML() {
    return [{ tag: 'div[data-toc]' }];
  },
  renderHTML({ node }) {
    return ['div', { 'data-toc': '', 'data-level': String(node.attrs.level), class: 'toc' }, 'Table of contents'];
  },
  markdownTokenizer: {
    name: 'toc',
    level: 'block',
    start: (src: string) => src.search(/^```toc/m),
    tokenize(src: string) {
      const m = /^```toc[ \t]*\n(?:level:[ \t]*(\d)[ \t]*\n)?```[ \t]*(?:\n|$)/.exec(src);
      return m ? ({ type: 'toc', raw: m[0], level: m[1] ? Number(m[1]) : 3, explicit: Boolean(m[1]) } as any) : undefined;
    },
  },
  parseMarkdown: (token: any, h: any) => h.createNode('toc', { level: token.level }),
  renderMarkdown: (node: any) => `\`\`\`toc\nlevel: ${node.attrs.level}\n\`\`\``,
});

const FILE = /\.(?:excalidraw(?:\.svg)?|openflow\.json|bpmn|ofk|xlsx|csv|tsv|pdf|html?|d2|dot|gv)$/i;

/**
 * A card for a diagram, sheet, pdf or html file. Two source forms, remembered in `form`:
 * `![name](path)` alone in its paragraph, or a ```spreadsheet fence with `path:` and `name:`.
 */
export const FileCard = Node.create({
  name: 'fileCard',
  group: 'block',
  atom: true,
  addAttributes() {
    return { name: { default: '' }, path: { default: '' }, form: { default: 'embed' }, extra: { default: '' } };
  },
  parseHTML() {
    return [{ tag: 'div[data-filecard]' }];
  },
  renderHTML({ node }) {
    return ['div', { 'data-filecard': '', class: 'file-card', 'data-path': node.attrs.path }, `📄 ${node.attrs.name || node.attrs.path}`];
  },
  markdownTokenizer: {
    name: 'fileCard',
    level: 'block',
    start: (src: string) => src.search(/^(?:!\[|```spreadsheet)/m),
    tokenize(src: string) {
      const fence = /^```spreadsheet[ \t]*\n([\s\S]*?)\n```[ \t]*(?:\n|$)/.exec(src);
      if (fence) {
        const path = /^path:[ \t]*(.+?)[ \t]*$/m.exec(fence[1])?.[1];
        const name = /^name:[ \t]*(.+?)[ \t]*$/m.exec(fence[1])?.[1] ?? '';
        const extra = fence[1].split('\n').filter((l) => l.trim() && !/^(path|name):/.test(l)).join('\n');
        return path && FILE.test(path) ? ({ type: 'fileCard', raw: fence[0], name, path, form: 'fence', extra } as any) : undefined;
      }
      const m = /^!\[([^\]\n]*)\]\(([^)\s]+)\)[ \t]*(?:\n|$)/.exec(src);
      return m && FILE.test(m[2]) ? ({ type: 'fileCard', raw: m[0], name: m[1], path: m[2], form: 'embed' } as any) : undefined;
    },
  },
  parseMarkdown: (token: any, h: any) => h.createNode('fileCard', { name: token.name, path: token.path, form: token.form, extra: token.extra ?? '' }),
  renderMarkdown: (node: any) =>
    node.attrs.form === 'fence'
      ? `\`\`\`spreadsheet\npath: ${node.attrs.path}\n${node.attrs.name ? `name: ${node.attrs.name}\n` : ''}${node.attrs.extra ? `${node.attrs.extra}\n` : ''}\`\`\``
      : `![${node.attrs.name}](${node.attrs.path})`,
});
