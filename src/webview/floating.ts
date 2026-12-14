import { NodeSelection } from '@tiptap/pm/state';
import { openDocument } from '../core/document';
import { renderHtml } from '../core/export/htmlRenderer';
import { unlinkAt } from '../core/unlink';
import { suggestNotes, wikilinkQueryBefore } from '../core/vault/suggest';
import { commandsFor } from '../shared/commands';
import { WebviewToHost } from '../shared/messages';
import type { LinkPreview } from '../shared/messages';
import { openMenu } from './components/menu';
import { openPopoverAt } from './components/popover';
import { notify } from './components/notify';
import { place } from './components/overlay';
import { hooks, runCommand } from './commandRuns';
import { ic } from './icons';
import { blockHandleEntries, insertEntries, openContextMenu, openInsertMenu, paragraphEntries } from './menus';
import { caretRect, editor, el, post, S } from './state';
import { ignoreWord, spellSuggest } from './spellcheck';

// ---------- slash menu: typing "/" at the start of a block opens the searchable insert menu ----------
let slashMenu: ReturnType<typeof openMenu> | null = null;
export function updateSlash(): void {
  const e = editor();
  if (slashMenu || !e.isFocused || !e.state.selection.empty) return;
  const { $from } = e.state.selection;
  const before = $from.parent.textBetween(0, $from.parentOffset, undefined, '￼');
  if (before !== '/') return;
  const c = caretRect();
  const at = e.state.selection.from;
  slashMenu = openMenu({ x: c.left, y: c.bottom + 4 }, openInsertEntries(''), { className: 'ui-slash', search: { placeholder: 'Search blocks', source: (q) => (q ? (openInsertEntries(q)) : openInsertEntries('')) }, onClose: () => {
    slashMenu = null;
    const s = editor().state;
    if (s.doc.textBetween(Math.max(0, at - 1), Math.min(at, s.doc.content.size)) === '/') editor().chain().deleteRange({ from: at - 1, to: at }).focus().run();
  } });
}
const openInsertEntries = (q: string) => insertEntries(q, 'slash');

// ---------- block handle: drag handle + insert button in the gutter ----------
const handle = el('div', 'block-handle');
const plus = el('button', 'ui-icon-button'); plus.title = 'Add block'; plus.setAttribute('aria-label', 'Add block'); plus.innerHTML = ic('add');
const grip = el('button', 'ui-icon-button'); grip.title = 'Drag to move, click for the block menu'; grip.setAttribute('aria-label', 'Block handle'); grip.innerHTML = ic('gap:grip'); grip.draggable = true;
handle.append(plus, grip);
document.body.appendChild(handle);
const gap = el('div', 'block-gap');
document.body.appendChild(gap);
let hover: HTMLElement | null = null;
// The handle sits in the gutter left of the block, so the pointer crosses empty space to reach it. Hide after a short grace period, not at once.
let hideTimer: ReturnType<typeof setTimeout> | undefined;
const keepHandle = () => clearTimeout(hideTimer);
handle.addEventListener('mouseenter', keepHandle);

document.addEventListener('mousemove', (ev) => {
  const t = ev.target as HTMLElement;
  const blk = t?.closest?.('.markdown-editor > *') as HTMLElement | null;
  if (blk && blk.parentElement?.classList.contains('markdown-editor')) {
    keepHandle();
    hover = blk;
    const r = blk.getBoundingClientRect();
    handle.style.display = 'flex';
    handle.style.top = `${r.top + 2}px`;
    handle.style.left = `${r.left - 46}px`;
  } else if (t?.closest?.('.block-handle')) keepHandle();
  else { clearTimeout(hideTimer); hideTimer = setTimeout(() => { handle.style.display = 'none'; }, 600); }
});
const blockPos = (): number => {
  const view = editor().view;
  const inner = view.posAtDOM(hover!, 0);
  const $p = view.state.doc.resolve(inner);
  return $p.depth === 0 ? inner : $p.before(1);
};
grip.onclick = () => { if (!hover || !S.session) return; const e = editor(); e.view.dispatch(e.state.tr.setSelection(NodeSelection.create(e.state.doc, blockPos()))); openMenu(grip, blockHandleEntries()); };
plus.onclick = () => {
  if (!hover || !S.session) return;
  const e = editor();
  const node = e.state.doc.nodeAt(blockPos())!;
  const after = blockPos() + node.nodeSize;
  e.chain().insertContentAt(after, { type: 'paragraph' }).setTextSelection(after + 1).focus().run();
  openInsertMenu(plus);
};
grip.addEventListener('dragstart', (ev) => {
  if (!S.session || !hover) return;
  const view = editor().view;
  const sel = NodeSelection.create(view.state.doc, blockPos());
  view.dispatch(view.state.tr.setSelection(sel));
  (view as any).dragging = { slice: sel.content(), move: true };
  ev.dataTransfer?.setDragImage(hover, 0, 0);
  if (ev.dataTransfer) ev.dataTransfer.effectAllowed = 'move';
});
document.addEventListener('dragover', (ev) => {
  if (!(ev.target as HTMLElement)?.closest?.('.markdown-editor')) return;
  const blk = (ev.target as HTMLElement).closest('.markdown-editor > *') as HTMLElement | null;
  if (!blk || ev.dataTransfer?.types.includes('Files')) return;
  const r = blk.getBoundingClientRect();
  const y = ev.clientY < r.top + r.height / 2 ? r.top - 3 : r.bottom + 3;
  gap.style.cssText = `display:block;left:${r.left}px;width:${r.width}px;top:${y}px`; // the drop line
});
document.addEventListener('drop', () => { gap.style.display = 'none'; });
document.addEventListener('dragend', () => { gap.style.display = 'none'; });

// ---------- link popover (hover): preview, edit, open, copy, remove ----------
let pop: ReturnType<typeof openPopoverAt> | null = null;
let anchor: { el: HTMLElement; target: string } | null = null;
let showT: ReturnType<typeof setTimeout> | undefined;
let hideT: ReturnType<typeof setTimeout> | undefined;
const linkAt = (n: HTMLElement | null) => {
  const a = n?.closest?.('#editor a[href], #editor [data-wikilink], #editor [data-embedchip]') as HTMLElement | null;
  if (!a) return null;
  const href = a.getAttribute('href');
  if (href !== null) return href.startsWith('#') ? null : { el: a, target: href };
  return { el: a, target: `[[${a.dataset.target ?? ''}]]` };
};
const hidePop = () => { clearTimeout(showT); pop?.close(); pop = null; anchor = null; };
const softHide = () => { clearTimeout(hideT); hideT = setTimeout(hidePop, 250); };
document.addEventListener('mouseover', (ev) => {
  const t = ev.target as HTMLElement;
  if (pop?.el.contains(t)) return void clearTimeout(hideT);
  const hit = linkAt(t);
  if (!hit) return;
  clearTimeout(hideT);
  if (anchor?.el === hit.el) return;
  hidePop();
  anchor = hit;
  showT = setTimeout(() => post({ type: WebviewToHost.PREVIEW_REQUEST, target: hit.target }), 350);
});
document.addEventListener('mouseout', (ev) => {
  const to = ev.relatedTarget as HTMLElement | null;
  if (to && (pop?.el.contains(to) || linkAt(to)?.el === anchor?.el)) return;
  if (anchor || pop) softHide();
});

function unlinkAnchor(a: HTMLElement): void {
  if (!S.session) return;
  const view = editor().view;
  const atom = a.hasAttribute('data-wikilink') || a.hasAttribute('data-embedchip');
  unlinkAt(editor(), atom ? view.posAtDOM(a.parentNode!, Array.prototype.indexOf.call(a.parentNode!.childNodes, a)) : view.posAtDOM(a, 0) + 1);
}

export function showPreview(target: string, p: LinkPreview): void {
  if (!anchor || anchor.target !== target) return;
  const a = anchor.el;
  const card = el('div', 'link-popover');
  const head = el('div', 'link-popover-head');
  const name = p.kind === 'url' ? p.url : p.kind === 'missing' ? p.target : p.kind === 'blocked' ? target : p.path;
  head.innerHTML = ic(p.kind === 'url' ? 'link-external' : 'file');
  head.appendChild(Object.assign(el('span', '', name), { title: name }));
  const body = el('div', 'link-popover-body');
  if (p.kind === 'markdown') { try { body.innerHTML = renderHtml(openDocument(p.text).editor.getJSON() as any); } catch { body.textContent = p.text; } }
  else if (p.kind === 'code') body.appendChild(Object.assign(el('pre'), { textContent: p.text }));
  else { body.classList.add('muted'); body.textContent = p.kind === 'missing' ? 'Linked file not found.' : p.kind === 'url' ? 'External link.' : p.kind === 'blocked' ? 'This link type is blocked.' : 'No preview is available for this file type.'; }
  if ((p.kind === 'markdown' || p.kind === 'code') && p.truncated) body.appendChild(el('div', 'more', 'Preview truncated'));
  const actions = el('div', 'link-popover-actions');
  const act = (icon: string, label: string, run: () => void, danger = false) => {
    const b = el('button', `ui-button ghost${danger ? ' danger' : ''}`); b.innerHTML = `${ic(icon, 14)}<span>${label}</span>`;
    b.onmousedown = (e) => e.preventDefault();
    b.onclick = () => { run(); hidePop(); };
    actions.appendChild(b);
  };
  if (p.kind !== 'blocked') act('link-external', 'Open', () => post({ type: WebviewToHost.OPEN_LINK, target }));
  if (p.kind !== 'url' && p.kind !== 'blocked' && p.kind !== 'missing') act('go-to-file', 'Open as text', () => post({ type: WebviewToHost.OPEN_AS_TEXT, target }));
  act('edit', 'Edit', () => { const pos = editor().view.posAtDOM(a, 0) + 1; editor().chain().setTextSelection(pos).run(); hooks.openLinkDialog(); });
  act('copy', 'Copy', () => void navigator.clipboard.writeText(target).then(() => notify({ tone: 'success', message: 'Link copied' })));
  act('debug-disconnect', 'Remove', () => unlinkAnchor(a), true);
  card.append(head, body, actions);
  pop = openPopoverAt(a, card, 'link-popover-wrap');
  pop.el.onmouseenter = () => clearTimeout(hideT);
  pop.el.onmouseleave = softHide;
}

// ---------- selection bar (optional beta: showSelectionToolbar) ----------
let bar: HTMLElement | null = null;
export function updateSelectionBar(): void {
  const e = S.session?.editor;
  if (!e || !S.settings?.showSelectionToolbar || e.state.selection.empty || !e.isFocused) { bar?.remove(); bar = null; return; }
  bar?.remove();
  bar = el('div', 'ui-floating-bar');
  const turn = el('button', 'ui-icon-button labelled'); turn.innerHTML = `<span>Turn into</span><span class="codicon codicon-chevron-down ui-caret"></span>`;
  turn.onmousedown = (ev) => ev.preventDefault();
  turn.onclick = () => openMenu(turn, paragraphEntries(true));
  bar.appendChild(turn);
  for (const c of commandsFor('selection')) {
    const b = el('button', 'ui-icon-button'); b.title = c.label; b.dataset.tip = c.label; b.setAttribute('aria-label', c.label); b.innerHTML = ic(c.icon);
    b.onmousedown = (ev) => ev.preventDefault();
    b.onclick = () => runCommand(c.id, b);
    bar.appendChild(b);
  }
  const { from } = e.state.selection;
  const c = caretRect(from);
  place(bar, { x: c.left, y: c.top - 44 });
}

// ---------- wikilink suggestions after "[[" ----------
let sug: ReturnType<typeof openMenu> | null = null;
export function updateSuggest(): void {
  const e = editor();
  const { $from, empty } = e.state.selection;
  const q = empty && e.isFocused ? wikilinkQueryBefore($from.parent.textBetween(0, $from.parentOffset, undefined, '￼')) : null;
  if (q === null) { sug?.close(); sug = null; return; }
  const names = suggestNotes(S.noteNames, q);
  if (!names.length) { sug?.close(); sug = null; return; }
  sug?.close();
  const c = caretRect();
  sug = openMenu({ x: c.left, y: c.bottom + 4 }, names.map((n) => ({ label: n, icon: 'bracket', run: () => {
    const to = e.state.selection.from;
    e.chain().focus().insertContentAt({ from: to - q.length - 2, to }, [{ type: 'wikilink', attrs: { target: n, label: '' } }, { type: 'text', text: ' ' }]).run();
  } })), { onClose: () => { sug = null; } });
  editor().commands.focus(); // keep typing in the document; the menu only listens for arrows/Enter
  const list = sug.el;
  document.addEventListener('keydown', function onKey(ev) {
    if (!sug || sug.el !== list) return void document.removeEventListener('keydown', onKey, true);
    if (['ArrowDown', 'ArrowUp', 'Enter', 'Tab'].includes(ev.key)) { ev.preventDefault(); ev.stopPropagation(); list.dispatchEvent(new KeyboardEvent('keydown', { key: ev.key === 'Tab' ? 'Enter' : ev.key })); }
  }, true);
}

// ---------- emoji popover (content, not chrome) ----------
const EMOJI = ['\u{1F600}', '\u{1F604}', '\u{1F609}', '\u{1F60D}', '\u{1F914}', '\u{1F605}', '\u{1F60E}', '\u{1F64C}', '\u{1F44D}', '\u{1F44E}', '\u{1F44F}', '\u{1F64F}', '\u{1F525}', '✅', '❌', '⚠️', '\u{1F4A1}', '\u{1F4CC}', '\u{1F4DD}', '\u{1F4CE}', '\u{1F680}', '⭐', '\u{1F389}', '❤️', '\u{1F41B}', '\u{1F512}', '\u{1F4CA}', '⏳', '➡️', '✔️'];
hooks.openEmoji = (anchorEl) => {
  const grid = el('div', 'ui-swatch-grid'); grid.style.gridTemplateColumns = 'repeat(6, 32px)';
  const p = openPopoverAt(anchorEl ?? { x: window.innerWidth / 2, y: 120 }, grid);
  for (const em of EMOJI) {
    const b = el('button', 'ui-icon-button', em); b.onmousedown = (ev) => ev.preventDefault();
    b.onclick = () => { editor().chain().focus().insertContent(em).run(); p.close(); };
    grid.appendChild(b);
  }
};

// ---------- context menu (right-click) ----------
document.addEventListener('contextmenu', (ev) => {
  if (!S.session || !(ev.target as HTMLElement).closest?.('.markdown-editor')) return;
  ev.preventDefault();
  const mis = (ev.target as HTMLElement).closest('.misspelled') as HTMLElement | null;
  const word = mis?.textContent ?? '';
  openContextMenu(ev.clientX, ev.clientY, mis ? { word, suggestions: spellSuggest(word), replace: (w) => { const pos = editor().view.posAtDOM(mis, 0); editor().chain().focus().insertContentAt({ from: pos, to: pos + word.length }, w).run(); }, ignore: () => { ignoreWord(word); editor().view.dispatch(editor().state.tr); }, add: () => { ignoreWord(word); editor().view.dispatch(editor().state.tr); notify({ tone: 'success', message: `Added "${word}" to the dictionary` }); } } : undefined);
});
