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
  session.editor.on('update', () => {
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
  refreshChrome();
}

type Cmd = [label: string, title: string, run: () => void];
function renderToolbar(): void {
  const e = session!.editor;
  const chain = () => e.chain().focus();
  const cmds: Cmd[] = [
    ['B', 'Bold', () => chain().toggleBold().run()],
    ['I', 'Italic', () => chain().toggleItalic().run()],
    ['U', 'Underline', () => chain().toggleUnderline().run()],
    ['S', 'Strikethrough', () => chain().toggleStrike().run()],
    ['`', 'Inline code', () => chain().toggleCode().run()],
    ['H1', 'Heading 1', () => chain().toggleHeading({ level: 1 }).run()],
    ['H2', 'Heading 2', () => chain().toggleHeading({ level: 2 }).run()],
    ['H3', 'Heading 3', () => chain().toggleHeading({ level: 3 }).run()],
    ['•', 'Bullet list', () => chain().toggleBulletList().run()],
    ['1.', 'Numbered list', () => chain().toggleOrderedList().run()],
    ['☑', 'Task list', () => chain().toggleTaskList().run()],
    ['❝', 'Quote', () => chain().toggleBlockquote().run()],
    ['{ }', 'Code block', () => chain().toggleCodeBlock().run()],
    ['―', 'Divider', () => chain().setHorizontalRule().run()],
    ['▦', 'Insert table 3×2', () => chain().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run()],
    ['+⇥', 'Add column after', () => chain().addColumnAfter().run()],
    ['+↧', 'Add row after', () => chain().addRowAfter().run()],
    ['−⇥', 'Delete column', () => chain().deleteColumn().run()],
    ['−↧', 'Delete row', () => chain().deleteRow().run()],
    ['A↓', 'Sort table column A→Z', () => sortTable(true)],
    ['Z↓', 'Sort table column Z→A', () => sortTable(false)],
    ['✕▦', 'Delete table', () => chain().deleteTable().run()],
    ['🔗', 'Link (Cmd/Ctrl+K)', () => openLinkBar()],
    ['🔍', 'Find & replace (Cmd/Ctrl+F)', () => openFind()],
    ['☰', 'Outline', () => document.getElementById('outline')!.classList.toggle('open')],
    ['</>', 'Toggle source', () => toggleSource()],
    ['⧉', 'Duplicate block', () => duplicateBlock(e)],
    ['↑', 'Move block up', () => moveBlock(e, -1)],
    ['↓', 'Move block down', () => moveBlock(e, 1)],
    ['🗑', 'Delete block', () => deleteBlock(e)],
    ['Tx', 'Clear formatting', () => chain().unsetAllMarks().clearNodes().run()],
    ['😀', 'Emoji', () => openEmoji()],
    ['⎘MD', 'Copy as Markdown', () => void copyAsMarkdown()],
    ['⎗MD', 'Paste as Markdown', () => void pasteAsMarkdown()],
    ['¶', 'Remove hard line breaks', () => unwrapParagraphs()],
    ['↶', 'Undo', () => chain().undo().run()],
    ['↷', 'Redo', () => chain().redo().run()],
  ];
  const bar = document.getElementById('toolbar')!;
  bar.innerHTML = '';
  const sel = document.createElement('select');
  sel.title = 'Block type';
  for (const [v, l] of [['p', 'Paragraph'], ['1', 'Heading 1'], ['2', 'Heading 2'], ['3', 'Heading 3'], ['4', 'Heading 4']]) sel.add(new Option(l, v));
  sel.onchange = () => (sel.value === 'p' ? chain().setParagraph().run() : chain().setHeading({ level: Number(sel.value) as 1 | 2 | 3 | 4 }).run());
  e.on('selectionUpdate', () => { const h = e.getAttributes('heading').level; sel.value = e.isActive('heading') ? String(h) : 'p'; });
  bar.appendChild(sel);
  for (const [label, title, run] of cmds) {
    const b = document.createElement('button');
    b.textContent = label;
    b.title = title;
    b.onmousedown = (ev) => ev.preventDefault();
    b.onclick = run;
    bar.appendChild(b);
  }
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
  else if (m.type === HostToWebview.IMAGE_SAVED) {
    session?.editor.chain().focus().setImage({ src: m.src, alt: m.alt }).run();
    if (m.warning) $('status').textContent = m.warning;
  }
  else if (m.type === HostToWebview.EXPORT_REQUEST) void exportNow(m.format);
  else if (m.type === HostToWebview.UPDATE && m.markdown !== lastSent) {
    baseUri = m.baseUri;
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

function refreshChrome(): void {
  if (!session) return;
  const md = session.serialize();
  const st = documentStats(md);
  $('status').textContent = `${st.words} words · ${st.characters} chars · ${st.readingMinutes} min read`;
  const nav = $('outline');
  nav.innerHTML = '';
  const headings: { text: string; pos: number }[] = [];
  session.editor.state.doc.descendants((n, pos) => { if (n.type.name === 'heading') headings.push({ text: n.textContent, pos }); });
  const items = outline(md, 3);
  items.forEach((it, i) => {
    const a = document.createElement('a');
    a.textContent = it.text;
    a.style.paddingLeft = `${(it.level - 1) * 12}px`;
    a.onclick = () => {
      const h = headings[i];
      if (!h) return;
      session!.editor.chain().focus().setTextSelection(h.pos + 1).scrollIntoView().run();
    };
    nav.appendChild(a);
  });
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
