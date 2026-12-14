import { openDocument, DocumentSession } from '../core/document';
import { MermaidCodeBlock, renderDiagramsForExport } from './mermaidCodeBlock';
import { TocView } from './tocView';
import { SpellCheck } from './spellcheck';
import { documentStats } from '../core/stats';
import { outline } from '../core/outline';
import { findAll, replaceAll } from '../core/find';
import { tabularToMarkdown } from '../core/paste';
import { sortTableByColumn } from '../core/tableOps';
import { suggestNotes, wikilinkQueryBefore } from '../core/vault/suggest';
import { duplicateBlock, moveBlock, deleteBlock } from '../core/blockOps';
import { removeHardLineBreaks } from '../core/textOps';
import { filterSlash, SlashItem } from '../core/slash';
import Typography from '@tiptap/extension-typography';
import { NodeSelection } from '@tiptap/pm/state';
import { button, sep, showMenu, MenuItem } from './ui';
import { icon, IconName } from '../shared/icons';
import { unlinkAt } from '../core/unlink';
import { renderHtml } from '../core/export/htmlRenderer';
import type { LinkPreview } from '../shared/messages';
import { infoLine, issuesFor, outgoingLinks, reviewCommentsIn } from '../core/panelData';
import { SLASH_ITEMS } from '../core/slash';
import { HostToWebview, ToHost, ToWebview, WebviewToHost } from '../shared/messages';
import type { FlowSettings } from '../shared/settingsRegistry';
import type { ExportFormat } from '../shared/messages';

declare function acquireVsCodeApi(): { postMessage(m: ToHost): void };
const vscode = acquireVsCodeApi();
const post = (m: ToHost) => vscode.postMessage(m);

let session: DocumentSession | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastSent: string | undefined;
let sourceMode = false;
let noteNames: string[] = [];

let baseUri = '';
const resolveImageSrc = (src: string) =>
  /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(src) ? src : `${baseUri}/${encodeURI(src.replace(/^\.\//, ''))}`;

function load(markdown: string): void {
  clearTimeout(timer);
  lastSent = undefined;
  session?.editor.destroy();
  const el = document.getElementById('editor')!;
  el.innerHTML = '';
  session = openDocument(markdown, el, { resolveImageSrc, codeBlock: MermaidCodeBlock, overrides: [TocView], extra: [SpellCheck, Typography], imageResize: true });
  session.editor.on('selectionUpdate', () => { if (activeTab === 'outline') refreshChrome(); });
  session.editor.on('update', () => {
    updatedAt = Date.now();
    refreshChrome();
    updateSuggest();
    updateSlash();
    clearTimeout(timer);
    timer = setTimeout(() => {
      lastSent = session!.serialize();
      post({ type: WebviewToHost.EDIT, markdown: lastSent });
    }, 300);
  });
  renderToolbar();
  renderTabs();
  refreshChrome();
}

const COLORS: [string, string][] = [['Red', '#E53935'], ['Orange', '#FB8C00'], ['Yellow', '#F9A825'], ['Green', '#43A047'], ['Teal', '#00897B'], ['Blue', '#1E88E5'], ['Purple', '#8E24AA'], ['Grey', '#757575']];
let updatedAt: number | undefined;
let backlinks: string[] = [];

function tableToCsv(): string | null {
  const { $from } = session!.editor.state.selection;
  for (let d = $from.depth; d > 0; d--) {
    if ($from.node(d).type.name !== 'table') continue;
    const rows: string[] = [];
    $from.node(d).forEach((r) => {
      const cells: string[] = [];
      r.forEach((c) => cells.push(/[",\n]/.test(c.textContent) ? `"${c.textContent.replace(/"/g, '""')}"` : c.textContent));
      rows.push(cells.join(','));
    });
    return rows.join('\n') + '\n';
  }
  return null;
}

function renderToolbar(): void {
  const e = session!.editor;
  const chain = () => e.chain().focus();
  const bar = $('toolbar');
  bar.innerHTML = '';
  const active: [HTMLButtonElement, () => boolean][] = [];
  const toggle = (label: string, title: string, run: () => void, isOn: () => boolean, cls = '') => {
    const b = button(label, title, run, { cls });
    active.push([b, isOn]);
    return b;
  };
  const run = (command: any) => post({ type: WebviewToHost.RUN_COMMAND, command });

  const indent = button(icon('indent'), 'Indent', (b) => showMenu(b, [
    { label: 'Indent list item', hint: 'Tab', run: () => chain().sinkListItem('listItem').run() || chain().sinkListItem('taskItem').run() },
    { label: 'Outdent list item', hint: 'Shift+Tab', run: () => chain().liftListItem('listItem').run() || chain().liftListItem('taskItem').run() },
  ]), { menu: true });

  const block = document.createElement('select');
  block.title = 'Block type';
  for (const [v, l] of [['p', 'Paragraph'], ['1', 'Heading 1'], ['2', 'Heading 2'], ['3', 'Heading 3'], ['4', 'Heading 4']]) block.add(new Option(l, v));
  block.onchange = () => (block.value === 'p' ? chain().setParagraph().run() : chain().setHeading({ level: Number(block.value) as 1 | 2 | 3 | 4 }).run());

  const colorBtn = button('<span class="swatch">A</span>', 'Text colour', (b) => showMenu(b, [
    ...COLORS.map(([name, hex]): MenuItem => ({ label: name, run: () => void chain().setMark('textColor', { color: hex }).run() })),
    'sep',
    { label: 'Remove colour', run: () => void chain().unsetMark('textColor').run() },
  ]), { menu: true });

  const tableBtn = button(icon('table'), 'Table', (b) => showMenu(b, [
    { label: 'Insert table 3×2', run: () => void chain().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run() },
    'sep',
    { label: 'Add row after', run: () => void chain().addRowAfter().run() },
    { label: 'Add column after', run: () => void chain().addColumnAfter().run() },
    { label: 'Sort A → Z', run: () => sortTable(true) },
    { label: 'Sort Z → A', run: () => sortTable(false) },
    { label: 'Export as CSV (copy)', run: () => { const csv = tableToCsv(); if (csv) void navigator.clipboard.writeText(csv).then(() => ($('status').textContent = 'Table copied as CSV')); } },
    'sep',
    { label: 'Delete row', run: () => void chain().deleteRow().run() },
    { label: 'Delete column', run: () => void chain().deleteColumn().run() },
    { label: 'Delete table', run: () => void chain().deleteTable().run() },
  ]), { menu: true });

  const insertBtn = button(`${icon('plus', 15)}<span class="lbl">Insert</span>`, 'Insert', (b) => showMenu(b, [
    ...SLASH_ITEMS.map((it): MenuItem => ({ label: it.label, run: () => { const c = chain(); typeof it.insert === 'string' ? c.insertContent(it.insert, { contentType: 'markdown' }).run() : c.insertContent(it.insert).run(); } })),
    'sep',
    { label: 'Emoji…', run: () => openEmoji() },
    { label: 'Find & replace', hint: '⌘F', run: () => openFind() },
  ]), { menu: true, cls: 'insert' });

  const more = button(icon('more'), 'More actions', (b) => showMenu(b, [
    { label: 'Export as HTML', run: () => void exportNow('html') },
    { label: 'Export as PDF', run: () => void exportNow('pdf') },
    { label: 'Export as Word (DOCX)', run: () => void exportNow('docx') },
    'sep',
    { label: 'Copy as Markdown', run: () => void copyAsMarkdown() },
    { label: 'Paste as Markdown', run: () => void pasteAsMarkdown() },
    { label: 'Clear formatting', run: () => void chain().unsetAllMarks().clearNodes().run() },
    { label: 'Remove hard line breaks', run: () => unwrapParagraphs() },
    'sep',
    { label: 'Duplicate block', run: () => void duplicateBlock(e) },
    { label: 'Move block up', run: () => void moveBlock(e, -1) },
    { label: 'Move block down', run: () => void moveBlock(e, 1) },
    { label: 'Delete block', run: () => void deleteBlock(e) },
    'sep',
    { label: 'Start presentation', run: () => run('startPresentation') },
    { label: 'Search notes…', run: () => run('searchNotes') },
    { label: 'Open graph', run: () => run('openGraph') },
    { label: 'Show broken links', run: () => run('showBrokenLinks') },
  ]), { menu: true });

  const panel = button(icon('panel'), 'Toggle properties panel', () => $('side').classList.toggle('closed'));

  const items: HTMLElement[] = [
    button(icon('save'), 'Save', () => run('save')),
    button(icon('code'), 'Toggle source', () => toggleSource()),
    indent,
    sep(),
    button(icon('undo'), 'Undo', () => void chain().undo().run()),
    button(icon('redo'), 'Redo', () => void chain().redo().run()),
    sep(),
    block,
    sep(),
    toggle('B', 'Bold (⌘B)', () => void chain().toggleBold().run(), () => e.isActive('bold'), 'b'),
    toggle('I', 'Italic (⌘I)', () => void chain().toggleItalic().run(), () => e.isActive('italic'), 'i'),
    toggle('U', 'Underline (⌘U)', () => void chain().toggleUnderline().run(), () => e.isActive('underline'), 'u'),
    toggle('S', 'Strikethrough', () => void chain().toggleStrike().run(), () => e.isActive('strike'), 's'),
    toggle(icon('code'), 'Inline code', () => void chain().toggleCode().run(), () => e.isActive('code')),
    toggle(icon('highlight'), 'Highlight', () => void chain().toggleHighlight().run(), () => e.isActive('highlight')),
    colorBtn,
    sep(),
    toggle(icon('list'), 'Bullet list', () => void chain().toggleBulletList().run(), () => e.isActive('bulletList')),
    toggle(icon('ordered'), 'Numbered list', () => void chain().toggleOrderedList().run(), () => e.isActive('orderedList')),
    toggle(icon('task'), 'Task list', () => void chain().toggleTaskList().run(), () => e.isActive('taskList')),
    toggle(icon('quote'), 'Quote', () => void chain().toggleBlockquote().run(), () => e.isActive('blockquote')),
    toggle(icon('codeblock'), 'Code block', () => void chain().toggleCodeBlock().run(), () => e.isActive('codeBlock')),
    sep(),
    button(icon('link'), 'Link (⌘K)', () => openLinkBar()),
    button(icon('filelink'), 'Wiki link', () => void chain().insertContent('[[').run()),
    tableBtn,
    insertBtn,
    Object.assign(document.createElement('span'), { className: 'grow' }),
    panel,
    more,
  ];
  items.forEach((x) => bar.appendChild(x));

  const sync = () => {
    active.forEach(([b, on]) => b.classList.toggle('on', on()));
    block.value = e.isActive('heading') ? String(e.getAttributes('heading').level) : 'p';
  };
  e.on('selectionUpdate', sync);
  e.on('transaction', sync);
  sync();
}

function applySettings(s: FlowSettings): void {
  const b = document.body;
  b.className = `${s.theme} theme-${s.themeFamily}`;
  b.style.setProperty('--flow-zoom', String(s.editorZoomLevel));
  b.style.setProperty('--flow-width', `${s.editorWidth}px`);
  b.classList.toggle('code-wrap', s.codeBlockWrap);
}

function toggleSource(): void {
  const host = document.getElementById('editor')!;
  if (!sourceMode) {
    const text = session ? session.serialize() : '';
    sourceMode = true;
    host.innerHTML = '';
    const ta = document.createElement('textarea');
    ta.id = 'source';
    ta.value = text;
    ta.oninput = () => {
      lastSent = ta.value;
      post({ type: WebviewToHost.EDIT, markdown: ta.value });
    };
    host.appendChild(ta);
    ta.focus();
  } else {
    const text = (document.getElementById('source') as HTMLTextAreaElement).value;
    sourceMode = false;
    load(text);
  }
}

window.addEventListener('message', (ev: MessageEvent<ToWebview>) => {
  const m = ev.data;
  if (m.type === HostToWebview.SETTINGS_UPDATE) applySettings(m.settings);
  else if (m.type === HostToWebview.NOTES) noteNames = m.names;
  else if (m.type === HostToWebview.PREVIEW) showPreview(m.target, m.preview);
  else if (m.type === HostToWebview.IMAGE_SAVED) {
    session?.editor.chain().focus().setImage({ src: m.src, alt: m.alt }).run();
    if (m.warning) $('status').textContent = m.warning;
  }
  else if (m.type === HostToWebview.EXPORT_REQUEST) void exportNow(m.format);
  else if (m.type === HostToWebview.UPDATE && m.markdown !== lastSent) {
    baseUri = m.baseUri;
    updatedAt = m.updatedAt;
    backlinks = m.backlinks ?? [];
    if (sourceMode) {
      const ta = document.getElementById('source') as HTMLTextAreaElement;
      if (ta.value !== m.markdown) ta.value = m.markdown;
    }
    else load(m.markdown);
  }
});
post({ type: WebviewToHost.READY });

// ---- chrome: status, outline ----
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const TABS: [string, IconName, string][] = [['outline', 'outline', 'Outline'], ['props', 'wrench', 'Properties'], ['links', 'link', 'Links'], ['graph', 'graph', 'Graph'], ['comments', 'comment', 'Comments'], ['issues', 'warning', 'Issues']];
let activeTab = 'outline';

function renderTabs(): void {
  const tabs = $('side-tabs');
  tabs.innerHTML = '';
  for (const [id, label, title] of TABS) {
    const b = document.createElement('button');
    b.innerHTML = id === 'outline' ? `${icon(label, 16)}<span>Outline</span>` : icon(label, 16);
    b.title = title;
    b.className = `side-tab${id === 'outline' ? ' text' : ''}${id === activeTab ? ' on' : ''}`;
    b.onclick = () => { activeTab = id; showPane(); renderTabs(); };
    tabs.appendChild(b);
  }
  showPane();
}
function showPane(): void {
  document.querySelectorAll<HTMLElement>('.pane').forEach((p) => p.classList.toggle('on', p.dataset.pane === activeTab));
}
$('side-close').onclick = () => $('side').classList.add('closed');

const row = (text: string, click?: () => void, cls = '', pad = 0) => {
  const d = document.createElement('div');
  d.textContent = text;
  d.className = `row ${cls}`;
  d.style.paddingLeft = `${pad}px`;
  if (click) d.onclick = click;
  return d;
};
const empty = (host: HTMLElement, text: string) => { host.innerHTML = ''; host.appendChild(row(text, undefined, 'muted')); };

function refreshChrome(): void {
  if (!session) return;
  const e = session.editor;
  const md = session.serialize();
  $('info').textContent = infoLine(updatedAt, documentStats(md));

  // outline (current heading highlighted)
  const nav = $('outline');
  nav.innerHTML = '';
  const headings: { text: string; pos: number }[] = [];
  e.state.doc.descendants((n, pos) => { if (n.type.name === 'heading') headings.push({ text: n.textContent, pos }); });
  const here = e.state.selection.from;
  const current = headings.reduce((acc, h, i) => (h.pos <= here ? i : acc), 0);
  outline(md, 6).forEach((it, i) => {
    const h = headings[i];
    nav.appendChild(row(it.text, () => h && e.chain().focus().setTextSelection(h.pos + 1).scrollIntoView().run(), i === current ? 'on' : '', (it.level - 1) * 14));
  });
  if (!headings.length) empty(nav, 'No headings yet.');

  // properties (frontmatter)
  const props = $('props');
  props.innerHTML = '';
  const fm = e.state.doc.firstChild?.type.name === 'frontmatter' ? e.state.doc.firstChild : null;
  if (fm) {
    const ta = document.createElement('textarea');
    ta.className = 'yaml';
    ta.value = fm.attrs.yaml;
    ta.oninput = () => e.view.dispatch(e.state.tr.setNodeMarkup(0, undefined, { yaml: ta.value }));
    props.appendChild(ta);
  } else {
    const b = document.createElement('button');
    b.textContent = 'Add properties';
    b.className = 'btn';
    b.onclick = () => e.chain().insertContentAt(0, { type: 'frontmatter', attrs: { yaml: 'title: ' } }).run();
    props.append(row('This note has no properties.', undefined, 'muted'), b);
  }

  // links: outgoing + backlinks
  const links = $('links');
  links.innerHTML = '';
  links.appendChild(row('Outgoing', undefined, 'head'));
  const out = outgoingLinks(md);
  out.forEach((l) => links.appendChild(row(l.heading ? `${l.target} # ${l.heading}` : l.target, () => post({ type: WebviewToHost.OPEN_LINK, target: /\.(md|markdown)$/i.test(l.target) ? l.target : `[[${l.target}]]` }))));
  if (!out.length) links.appendChild(row('None', undefined, 'muted'));
  links.appendChild(row('Backlinks', undefined, 'head'));
  backlinks.forEach((p) => links.appendChild(row(p.replace(/\.(md|markdown)$/i, ''), () => post({ type: WebviewToHost.OPEN_LINK, target: `[[${p.replace(/\.(md|markdown)$/i, '')}]]` }))));
  if (!backlinks.length) links.appendChild(row('None', undefined, 'muted'));

  // graph
  const g = $('graphpane');
  g.innerHTML = '';
  g.appendChild(row(`${out.length} outgoing · ${backlinks.length} incoming`, undefined, 'muted'));
  const open = document.createElement('button');
  open.className = 'btn';
  open.textContent = 'Open graph';
  open.onclick = () => post({ type: WebviewToHost.RUN_COMMAND, command: 'openGraph' });
  g.appendChild(open);

  // review comments
  const cm = $('comments');
  cm.innerHTML = '';
  reviewCommentsIn(md).forEach((c) => cm.appendChild(row(`${c.line + 1}: ${c.text}`, () => {
    e.state.doc.descendants((n, pos) => { if (n.type.name === 'reviewComment' && n.attrs.text === c.text) { e.chain().focus().setNodeSelection(pos).scrollIntoView().run(); return false; } });
  })));
  if (!cm.children.length) empty(cm, 'No open review comments.');

  // issues
  const is = $('issues');
  is.innerHTML = '';
  issuesFor(md, noteNames).forEach((i) => is.appendChild(row(`Line ${i.line + 1}: ${i.message}`, undefined, 'warn')));
  if (!is.children.length) empty(is, 'No issues found.');
}

// ---- find & replace ----
let findIndex = -1;
function openFind(): void {
  $('find').classList.add('open');
  $<HTMLInputElement>('find-q').focus();
}
function findNext(): void {
  const q = $<HTMLInputElement>('find-q').value;
  const hits = findAll(session!.editor.state.doc, q);
  $('find-count').textContent = q ? `${hits.length} found` : '';
  if (!hits.length) return;
  findIndex = (findIndex + 1) % hits.length;
  session!.editor.chain().setTextSelection(hits[findIndex]).scrollIntoView().run();
}
$('find-next').onclick = findNext;
$<HTMLInputElement>('find-q').oninput = () => { findIndex = -1; findNext(); };
$<HTMLInputElement>('find-q').onkeydown = (e) => { if (e.key === 'Enter') findNext(); if (e.key === 'Escape') $('find').classList.remove('open'); };
$('find-all').onclick = () => {
  const n = replaceAll(session!.editor, $<HTMLInputElement>('find-q').value, $<HTMLInputElement>('find-r').value);
  $('find-count').textContent = `${n} replaced`;
};
$('find-close').onclick = () => $('find').classList.remove('open');

// ---- link bar ----
function openLinkBar(): void {
  const bar = $('linkbar');
  bar.classList.add('open');
  const input = $<HTMLInputElement>('link-url');
  input.value = (session!.editor.getAttributes('link').href as string) ?? '';
  input.focus();
}
const applyLink = () => {
  const href = $<HTMLInputElement>('link-url').value.trim();
  const chain = session!.editor.chain().focus().extendMarkRange('link');
  (href ? chain.setLink({ href }) : chain.unsetLink()).run();
  $('linkbar').classList.remove('open');
};
$('link-ok').onclick = applyLink;
$('link-remove').onclick = () => { $<HTMLInputElement>('link-url').value = ''; applyLink(); };
$('link-close').onclick = () => $('linkbar').classList.remove('open');
$<HTMLInputElement>('link-url').onkeydown = (e) => { if (e.key === 'Enter') applyLink(); if (e.key === 'Escape') $('linkbar').classList.remove('open'); };

document.addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); openFind(); }
  if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); openLinkBar(); }
});

// ---- tables: sort by current column, paste tabular text ----
const sortTable = (asc: boolean) => void sortTableByColumn(session!.editor, asc);

document.addEventListener('paste', (ev) => {
  if (!session || sourceMode) return;
  const text = ev.clipboardData?.getData('text/plain') ?? '';
  const md = tabularToMarkdown(text);
  if (!md) return;
  ev.preventDefault();
  session.editor.commands.insertContent(md, { contentType: 'markdown' });
});

async function exportNow(format: ExportFormat): Promise<void> {
  if (!session) return;
  const sources: { lang: string; src: string }[] = [];
  session.editor.state.doc.descendants((n) => { if (n.type.name === 'codeBlock' && (n.attrs.language === 'mermaid' || n.attrs.language === 'vega-lite')) sources.push({ lang: n.attrs.language, src: n.textContent }); });
  const diagrams = await renderDiagramsForExport(sources);
  post({ type: WebviewToHost.EXPORT_PAYLOAD, format, doc: session.editor.getJSON(), diagrams });
}

// ---- wikilink autocomplete after typing [[ ----
let pop: HTMLDivElement | null = null;
let items: string[] = [];
let sel = 0;
function closeSuggest(): void { pop?.remove(); pop = null; items = []; }
function updateSuggest(): void {
  const e = session?.editor;
  if (!e || !e.isFocused) return closeSuggest();
  const { $from, empty } = e.state.selection;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\uFFFC');
  const q = empty ? wikilinkQueryBefore(before) : null;
  if (q === null) return closeSuggest();
  items = suggestNotes(noteNames, q);
  if (!items.length) return closeSuggest();
  sel = Math.min(sel, items.length - 1);
  if (!pop) { pop = document.createElement('div'); pop.className = 'suggest'; document.body.appendChild(pop); }
  const c = e.view.coordsAtPos(e.state.selection.from);
  pop.style.left = `${c.left}px`;
  pop.style.top = `${c.bottom + 4}px`;
  pop.innerHTML = '';
  items.forEach((name, i) => {
    const d = document.createElement('div');
    d.textContent = name;
    d.className = i === sel ? 'on' : '';
    d.onmousedown = (ev) => { ev.preventDefault(); chooseSuggest(i); };
    pop!.appendChild(d);
  });
}
function chooseSuggest(i: number): void {
  const e = session!.editor;
  const { $from } = e.state.selection;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\uFFFC');
  const q = wikilinkQueryBefore(before) ?? '';
  const to = e.state.selection.from;
  const from = to - q.length - 2;
  e.chain().focus().insertContentAt({ from, to }, [{ type: 'wikilink', attrs: { target: items[i], label: '' } }, { type: 'text', text: ' ' }]).run();
  closeSuggest();
}
document.addEventListener('keydown', (e) => {
  if (!pop) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % items.length; updateSuggest(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + items.length) % items.length; updateSuggest(); }
  else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); chooseSuggest(sel); }
  else if (e.key === 'Escape') closeSuggest();
}, true);

// ---- Cmd/Ctrl+click opens links, wikilinks and file cards ----
document.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest('a[href], .wikilink, .embed-card, .file-card, [data-target], [data-path]') as HTMLElement | null;
  if (!el || !(ev.metaKey || ev.ctrlKey)) return;
  const target = el.getAttribute('href') ?? (el.dataset.target ? `[[${el.dataset.target}]]` : el.dataset.path);
  if (!target) return;
  ev.preventDefault();
  post({ type: WebviewToHost.OPEN_LINK, target });
});

// ---- clipboard as markdown, unwrap, emoji ----
async function copyAsMarkdown(): Promise<void> {
  const e = session!.editor;
  const { from, to, empty } = e.state.selection;
  const nodes = (empty ? e.state.doc.content : e.state.doc.slice(from, to).content).toJSON() as any[];
  const blocks = nodes.map((n) => (n.type === 'text' ? { type: 'paragraph', content: [n] } : n));
  const md = e.markdown!.serialize({ type: 'doc', content: blocks });
  await navigator.clipboard.writeText(md);
  $('status').textContent = 'Copied as Markdown';
}
async function pasteAsMarkdown(): Promise<void> {
  const text = await navigator.clipboard.readText();
  session!.editor.chain().focus().insertContent(text, { contentType: 'markdown' }).run();
}
function unwrapParagraphs(): void {
  if (!session) return;
  const next = removeHardLineBreaks(session.serialize());
  load(next);
  lastSent = next;
  post({ type: WebviewToHost.EDIT, markdown: next });
}

const EMOJI = ['😀', '😄', '😉', '😍', '🤔', '😅', '😎', '🙌', '👍', '👎', '👏', '🙏', '🔥', '✅', '❌', '⚠️', '💡', '📌', '📝', '📎', '🚀', '⭐', '🎉', '❤️', '🐛', '🔒', '📊', '⏳', '➡️', '✔️'];
function openEmoji(): void {
  closeSuggest();
  const pick = document.createElement('div');
  pick.className = 'suggest emoji';
  const c = session!.editor.view.coordsAtPos(session!.editor.state.selection.from);
  pick.style.left = `${c.left}px`;
  pick.style.top = `${c.bottom + 4}px`;
  for (const em of EMOJI) {
    const b = document.createElement('span');
    b.textContent = em;
    b.onmousedown = (ev) => { ev.preventDefault(); session!.editor.chain().focus().insertContent(em).run(); pick.remove(); };
    pick.appendChild(b);
  }
  document.body.appendChild(pick);
  setTimeout(() => document.addEventListener('mousedown', () => pick.remove(), { once: true }), 0);
}

// ---- slash menu ----
let slash: HTMLDivElement | null = null;
let slashItems: SlashItem[] = [];
let slashSel = 0;
function closeSlash(): void { slash?.remove(); slash = null; slashItems = []; }
function slashQuery(): string | null {
  const e = session?.editor;
  if (!e || !e.isFocused || !e.state.selection.empty) return null;
  const { $from } = e.state.selection;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '\uFFFC');
  const m = /^\/([\w ]*)$/.exec(before);
  return m ? m[1] : null;
}
function updateSlash(): void {
  const q = slashQuery();
  if (q === null) return closeSlash();
  slashItems = filterSlash(q);
  if (!slashItems.length) return closeSlash();
  slashSel = Math.min(slashSel, slashItems.length - 1);
  if (!slash) { slash = document.createElement('div'); slash.className = 'suggest'; document.body.appendChild(slash); }
  const c = session!.editor.view.coordsAtPos(session!.editor.state.selection.from);
  slash.style.left = `${c.left}px`;
  slash.style.top = `${c.bottom + 4}px`;
  slash.innerHTML = '';
  slashItems.forEach((it, i) => {
    const d = document.createElement('div');
    d.textContent = it.label;
    d.className = i === slashSel ? 'on' : '';
    d.onmousedown = (ev) => { ev.preventDefault(); chooseSlash(i); };
    slash!.appendChild(d);
  });
}
function chooseSlash(i: number): void {
  const e = session!.editor;
  const item = slashItems[i];
  const to = e.state.selection.from;
  const from = to - (slashQuery()?.length ?? 0) - 1;
  const c = e.chain().focus().deleteRange({ from, to });
  if (typeof item.insert === 'string') c.insertContent(item.insert, { contentType: 'markdown' }); else c.insertContent(item.insert);
  c.run();
  closeSlash();
}
document.addEventListener('keydown', (e) => {
  if (!slash) return;
  if (e.key === 'ArrowDown') { e.preventDefault(); slashSel = (slashSel + 1) % slashItems.length; updateSlash(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); slashSel = (slashSel - 1 + slashItems.length) % slashItems.length; updateSlash(); }
  else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); chooseSlash(slashSel); }
  else if (e.key === 'Escape') closeSlash();
}, true);

// ---- images: paste and drop save the file next to the document ----
function uploadImages(files: FileList | File[] | null | undefined): boolean {
  const imgs = [...(files ?? [])].filter((f) => f.type.startsWith('image/'));
  for (const f of imgs) {
    const reader = new FileReader();
    reader.onload = () => post({ type: WebviewToHost.IMAGE_UPLOAD, name: f.name || `pasted-${Date.now()}.${f.type.split('/')[1] || 'png'}`, base64: String(reader.result).split(',')[1] ?? '' });
    reader.readAsDataURL(f);
  }
  return imgs.length > 0;
}
document.addEventListener('paste', (ev) => { if (uploadImages(ev.clipboardData?.files)) ev.preventDefault(); }, true);
document.addEventListener('drop', (ev) => { if (uploadImages(ev.dataTransfer?.files)) ev.preventDefault(); }, true);
document.addEventListener('dragover', (ev) => { if (ev.dataTransfer?.types.includes('Files')) ev.preventDefault(); });

// ---- block drag handle ----
const handle = document.createElement('div');
handle.id = 'drag-handle';
handle.draggable = true;
handle.innerHTML = icon('grip', 16);
handle.title = 'Drag to move block';
document.body.appendChild(handle);
let hoverBlock: HTMLElement | null = null;
document.addEventListener('mousemove', (ev) => {
  const el = (ev.target as HTMLElement)?.closest?.('.ProseMirror > *') as HTMLElement | null;
  if (el && el.parentElement?.classList.contains('ProseMirror')) {
    hoverBlock = el;
    const r = el.getBoundingClientRect();
    handle.style.display = 'block';
    handle.style.top = `${r.top + 2}px`;
    handle.style.left = `${r.left - 22}px`;
  } else if (!(ev.target as HTMLElement)?.closest?.('#drag-handle')) {
    handle.style.display = 'none';
  }
});
handle.addEventListener('dragstart', (ev) => {
  if (!session || !hoverBlock) return;
  const view = session.editor.view;
  const inner = view.posAtDOM(hoverBlock, 0);
  const $p = view.state.doc.resolve(inner);
  const pos = $p.depth === 0 ? inner : $p.before(1);
  const sel = NodeSelection.create(view.state.doc, pos);
  view.dispatch(view.state.tr.setSelection(sel));
  (view as any).dragging = { slice: sel.content(), move: true };
  ev.dataTransfer?.setDragImage(hoverBlock, 0, 0);
  if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
});

// ---- hover card for links: preview, open, edit, unlink ----
let card: HTMLDivElement | null = null;
let anchor: { el: HTMLElement; target: string } | null = null;
let showTimer: ReturnType<typeof setTimeout> | undefined;
let hideTimer: ReturnType<typeof setTimeout> | undefined;

function linkAt(el: HTMLElement | null): { el: HTMLElement; target: string } | null {
  const a = el?.closest?.('#editor a[href], #editor [data-wikilink], #editor [data-embedchip]') as HTMLElement | null;
  if (!a) return null;
  const href = a.getAttribute('href');
  if (href !== null) return href.startsWith('#') ? null : { el: a, target: href };
  return { el: a, target: `[[${a.dataset.target ?? ''}]]` };
}
function hideCard(): void { clearTimeout(showTimer); card?.remove(); card = null; anchor = null; }
function scheduleHide(): void { clearTimeout(hideTimer); hideTimer = setTimeout(hideCard, 250); }

document.addEventListener('mouseover', (ev) => {
  const t = ev.target as HTMLElement;
  if (card?.contains(t)) { clearTimeout(hideTimer); return; }
  const hit = linkAt(t);
  if (!hit) return;
  clearTimeout(hideTimer);
  if (anchor?.el === hit.el) return;
  hideCard();
  anchor = hit;
  showTimer = setTimeout(() => post({ type: WebviewToHost.PREVIEW_REQUEST, target: hit.target }), 350);
});
document.addEventListener('mouseout', (ev) => {
  const to = ev.relatedTarget as HTMLElement | null;
  if (to && (card?.contains(to) || linkAt(to)?.el === anchor?.el)) return;
  if (anchor || card) scheduleHide();
});

function unlinkAnchor(el: HTMLElement): void {
  if (!session) return;
  const view = session.editor.view;
  const atom = el.hasAttribute('data-wikilink') || el.hasAttribute('data-embedchip');
  const pos = atom ? view.posAtDOM(el.parentNode!, Array.prototype.indexOf.call(el.parentNode!.childNodes, el)) : view.posAtDOM(el, 0) + 1;
  unlinkAt(session.editor, pos);
}

function showPreview(target: string, p: LinkPreview): void {
  if (!anchor || anchor.target !== target) return;
  const { el } = anchor;
  card?.remove();
  card = document.createElement('div');
  card.className = 'link-card';
  const head = document.createElement('div');
  head.className = 'lc-head';
  const name = p.kind === 'url' ? p.url : p.kind === 'missing' ? p.target : p.kind === 'blocked' ? target : p.path;
  head.innerHTML = icon(p.kind === 'url' ? 'link' : 'file', 15);
  head.appendChild(Object.assign(document.createElement('span'), { textContent: name, title: name }));
  const body = document.createElement('div');
  body.className = 'lc-body';
  if (p.kind === 'markdown') {
    body.classList.add('md');
    try { body.innerHTML = renderHtml(openDocument(p.text).editor.getJSON() as any); } catch { body.textContent = p.text; }
  } else if (p.kind === 'code') {
    const pre = document.createElement('pre');
    pre.textContent = p.text;
    body.appendChild(pre);
  } else {
    body.classList.add('muted');
    body.textContent = p.kind === 'missing' ? 'This file could not be found.' : p.kind === 'url' ? 'External link.' : p.kind === 'blocked' ? 'This link type is blocked.' : 'No preview is available for this file type.';
  }
  if ((p.kind === 'markdown' || p.kind === 'code') && p.truncated) body.appendChild(Object.assign(document.createElement('div'), { className: 'lc-more', textContent: 'Preview truncated' }));

  const actions = document.createElement('div');
  actions.className = 'lc-actions';
  const act = (ic: IconName, label: string, run: () => void) => {
    const b = document.createElement('button');
    b.innerHTML = `${icon(ic, 14)}<span>${label}</span>`;
    b.onmousedown = (e) => e.preventDefault();
    b.onclick = () => { run(); hideCard(); };
    actions.appendChild(b);
  };
  if (p.kind !== 'blocked') act('open', 'Open', () => post({ type: WebviewToHost.OPEN_LINK, target }));
  if (p.kind === 'markdown' || p.kind === 'code') act('edit', 'Edit', () => post({ type: WebviewToHost.OPEN_AS_TEXT, target }));
  act('unlink', 'Unlink', () => unlinkAnchor(el));

  card.append(head, body, actions);
  const r = el.getBoundingClientRect();
  card.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - 420))}px`;
  card.style.top = `${r.bottom + 6}px`;
  card.onmouseenter = () => clearTimeout(hideTimer);
  card.onmouseleave = scheduleHide;
  document.body.appendChild(card);
}
