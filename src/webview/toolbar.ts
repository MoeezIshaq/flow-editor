import { COMMANDS } from '../shared/commands';
import { openMenu } from './components/menu';
import { runCommand } from './commandRuns';
import { ic } from './icons';
import { appEntries, blockName, entry, exportEntries, openInsertMenu, paragraphEntries, tableEntries } from './menus';
import { $, editor, el, S } from './state';
import { openTablePicker } from './components/tablePicker';

const cmd = (id: string) => COMMANDS.find((c) => c.id === id)!;

interface Item { id: string; node: HTMLElement; overflowId?: string; never?: boolean; sync?: () => void }
let items: Item[] = [];
let overflowBtn: HTMLButtonElement;
let saveBtn: HTMLButtonElement;
let dirty = false;

/** Overflow order: first hides first. "Never hide" items are not in this list. */
const OVERFLOW_ORDER = ['present', 'export', 'open-as-text', 'copy-file-link', 'redo', 'code-block', 'quote', 'task-list', 'table', 'insert-image', 'strike', 'underline', 'inline-code', 'highlight', 'text-colour', 'undo', 'save-to-git', 'insert'];

function iconBtn(id: string, opts: { menu?: boolean; label?: string; pressed?: () => boolean; onClick?: (b: HTMLButtonElement) => void } = {}): Item {
  const c = cmd(id);
  const b = el('button', `ui-icon-button${opts.label ? ' labelled' : ''}`) as HTMLButtonElement;
  b.innerHTML = ic(c.icon) + (opts.label ? `<span>${opts.label}</span>` : '') + (opts.menu ? '<span class="codicon codicon-chevron-down ui-caret"></span>' : '');
  b.dataset.tip = c.label;
  if (c.shortcut) b.dataset.shortcut = c.shortcut;
  b.title = c.label;
  b.setAttribute('aria-label', c.label);
  b.onmousedown = (e) => e.preventDefault(); // keep the editor selection
  b.onclick = () => (opts.onClick ? opts.onClick(b) : runCommand(id, b));
  return { id, node: b, sync: () => { if (opts.pressed) b.setAttribute('aria-pressed', String(opts.pressed())); } };
}

export function setDirty(on: boolean): void {
  dirty = on;
  if (!saveBtn) return;
  saveBtn.classList.toggle('primary', on);
  saveBtn.setAttribute('aria-disabled', String(!on));
  saveBtn.title = saveBtn.dataset.tip = on ? 'Save' : 'No unsaved changes';
}

export function renderToolbar(): void {
  const e = editor();
  const bar = $('toolbar');
  bar.innerHTML = '';
  const paragraph = el('button', 'ui-icon-button labelled') as HTMLButtonElement;
  paragraph.dataset.tip = 'Block type';
  paragraph.title = 'Block type';
  paragraph.onmousedown = (ev) => ev.preventDefault();
  paragraph.onclick = () => openMenu(paragraph, paragraphEntries());
  const paragraphItem: Item = { id: 'paragraph-menu', never: true, node: paragraph, sync: () => { paragraph.innerHTML = `<span>${blockName()}</span><span class="codicon codicon-chevron-down ui-caret"></span>`; } };

  const insertBtn = iconBtn('table', { label: 'Insert', onClick: (b) => openInsertMenu(b) });
  insertBtn.node.innerHTML = `${ic('add')}<span class="lbl">Insert</span><span class="codicon codicon-chevron-down ui-caret"></span>`;
  insertBtn.node.dataset.tip = insertBtn.node.title = 'Insert block';
  insertBtn.id = 'insert';

  const exportBtn = iconBtn('export-pdf', { menu: true, onClick: (b) => openMenu(b, exportEntries()) });
  exportBtn.node.innerHTML = `${ic('export')}<span class="codicon codicon-chevron-down ui-caret"></span>`;
  exportBtn.node.dataset.tip = exportBtn.node.title = 'Export';
  exportBtn.id = 'export';

  const tableBtn = iconBtn('table', { menu: true, onClick: (b) => {
    if (e.isActive('table')) return void openMenu(b, tableEntries());
    openMenu(b, [entry('table', { run: () => openTablePicker(b, (cols, rows) => e.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run(), () => runCommand('table')) })]);
  } });
  tableBtn.node.dataset.tip = tableBtn.node.title = 'Table';

  const colourBtn = iconBtn('text-colour', { menu: true });
  const press = (id: string, test: () => boolean) => iconBtn(id, { pressed: test });

  const insertImage = iconBtn('insert-image');
  const never = <T extends Item>(i: T): T => ((i.never = true), i);

  const save = iconBtn('save');
  saveBtn = save.node as HTMLButtonElement;
  const propsToggle = iconBtn('properties-toggle', { pressed: () => !$('inspector').classList.contains('closed') });
  overflowBtn = el('button', 'ui-icon-button') as HTMLButtonElement;
  overflowBtn.innerHTML = ic('chevron-right') + ic('chevron-right');
  overflowBtn.style.display = 'none';
  overflowBtn.title = overflowBtn.dataset.tip = 'More toolbar items';
  overflowBtn.setAttribute('aria-label', 'More toolbar items');
  const appBtn = el('button', 'ui-icon-button') as HTMLButtonElement;
  appBtn.innerHTML = ic('ellipsis');
  appBtn.title = appBtn.dataset.tip = 'App menu';
  appBtn.setAttribute('aria-label', 'App menu');
  appBtn.onmousedown = (ev) => ev.preventDefault();
  appBtn.onclick = () => openMenu(appBtn, appEntries());

  const groups: { items: Item[] }[] = [
    { items: [never(save), iconBtn('save-to-git'), exportBtn] },
    { items: [iconBtn('undo'), iconBtn('redo')] },
    { items: [paragraphItem] },
    { items: [never(press('bold', () => e.isActive('bold'))), never(press('italic', () => e.isActive('italic'))), press('underline', () => e.isActive('underline')), press('strike', () => e.isActive('strike')),
      press('inline-code', () => e.isActive('code')), press('highlight', () => e.isActive('highlight')), colourBtn] },
    { items: [never(press('bullet-list', () => e.isActive('bulletList'))), never(press('numbered-list', () => e.isActive('orderedList'))), press('task-list', () => e.isActive('taskList')),
      press('quote', () => e.isActive('blockquote')), press('code-block', () => e.isActive('codeBlock'))] },
    { items: [never(iconBtn('link', { pressed: () => e.isActive('link') })), insertImage, tableBtn] },
    { items: [insertBtn] },
  ];
  // overflow ids for each item (matches OVERFLOW_ORDER)
  const idMap: [Item, string][] = [[exportBtn, 'export'], [insertBtn, 'insert'], [tableBtn, 'table'], [insertImage, 'insert-image'], [colourBtn, 'text-colour']];
  idMap.forEach(([i, id]) => (i.id = id));

  items = [];
  const groupEls: HTMLElement[] = [];
  groups.forEach((g, gi) => {
    const wrap = el('div', 'ui-toolbar-group');
    g.items.forEach((i) => { wrap.appendChild(i.node); items.push(i); });
    groupEls.push(wrap);
    if (gi < groups.length) bar.appendChild(wrap);
    if (gi < groups.length - 1 && gi !== 5) bar.appendChild(el('span', 'ui-divider'));
  });
  bar.appendChild(el('span', 'ui-toolbar-grow'));
  const right = el('div', 'ui-toolbar-group');
  const rightItems = [iconBtn('open-as-text'), iconBtn('copy-file-link'), iconBtn('present'), propsToggle];
  rightItems.forEach((i) => { right.appendChild(i.node); items.push(i); });
  bar.append(overflowBtn, el('span', 'ui-divider'), right, appBtn);

  const sync = () => items.forEach((i) => i.sync?.());
  e.on('selectionUpdate', sync);
  e.on('transaction', sync);
  sync();
  setDirty(dirty);
  layout();
}

/** Hide items one at a time into the overflow button, in the documented order, until the toolbar fits. */
export function layout(): void {
  const bar = $('toolbar');
  if (!bar || !overflowBtn) return; // the resize observer can fire before the toolbar is built
  items.forEach((i) => { i.node.style.display = ''; });
  const inTable = S.session?.editor.isActive('table');
  const hide = OVERFLOW_ORDER.filter((id) => !(id === 'table' && inTable));
  const hidden: string[] = [];
  overflowBtn.style.display = 'none';
  const insert = items.find((i) => i.id === 'insert');
  if (bar.scrollWidth > bar.clientWidth + 1 && insert) insert.node.querySelector('.lbl')?.remove(); // stage 1: the label drops first
  for (const id of hide) {
    if (bar.scrollWidth <= bar.clientWidth + 1) break;
    const it = items.find((i) => i.id === id);
    if (!it) continue;
    it.node.style.display = 'none';
    hidden.push(id);
    overflowBtn.style.display = '';
  }
  overflowBtn.onmousedown = (ev) => ev.preventDefault();
  overflowBtn.onclick = () => openMenu(overflowBtn, [...hidden].reverse().map((id) => (id === 'export' ? { label: 'Export', icon: 'export', submenu: exportEntries() }
    : id === 'table' ? { label: 'Table', icon: 'table', submenu: tableEntries() } : id === 'insert' ? { label: 'Insert block', icon: 'add', run: () => openInsertMenu(overflowBtn) } : entry(id, {}, overflowBtn))));
  // a divider next to hidden/empty groups would look orphaned
  bar.querySelectorAll<HTMLElement>('.ui-divider').forEach((d) => {
    const next = d.nextElementSibling as HTMLElement | null;
    d.style.display = next && next.classList.contains('ui-toolbar-group') && [...next.children].every((c) => (c as HTMLElement).style.display === 'none') ? 'none' : '';
  });
}

if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => layout()).observe(document.documentElement);
