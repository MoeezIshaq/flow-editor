import { COMMANDS, GROUP_ORDER, commandsFor, fuzzyMatch, searchCommands, Command } from '../shared/commands';
import { MenuEntry, openMenu } from './components/menu';
import { runCommand } from './commandRuns';
import { editor, S } from './state';

const byId = (id: string) => COMMANDS.find((c) => c.id === id)!;

/** Registry command -> menu entry (icon, shortcut, danger all come from the registry). */
export function entry(cmdOrId: Command | string, over: Partial<Extract<MenuEntry, { label: string }>> = {}, anchor?: HTMLElement): MenuEntry {
  const c = typeof cmdOrId === 'string' ? byId(cmdOrId) : cmdOrId;
  return { label: c.label, icon: c.icon, shortcut: c.shortcut, danger: c.danger, run: () => runCommand(c.id, anchor), ...over };
}

function inContext(): 'table' | 'image' | 'text' {
  const e = editor();
  if (e.isActive('table')) return 'table';
  if (e.isActive('image')) return 'image';
  return 'text';
}

const HEADINGS = [1, 2, 3, 4, 5];
export function blockName(): string {
  const e = editor();
  for (const n of HEADINGS) if (e.isActive('heading', { level: n })) return `Heading ${n}`;
  if (e.isActive('alert')) return 'Callout';
  if (e.isActive('codeBlock')) return 'Code block';
  if (e.isActive('blockquote')) return 'Quote';
  if (e.isActive('bulletList')) return 'Bullet list';
  if (e.isActive('orderedList')) return 'Numbered list';
  if (e.isActive('taskList')) return 'Task list';
  return 'Paragraph';
}

/** Paragraph menu: radio items (current checked), then "Callouts", then conditional removers. */
export function paragraphEntries(withLists = false): MenuEntry[] {
  const e = editor();
  const cur = blockName();
  const rad = (id: string, name: string): MenuEntry => entry(id, { radio: true, checked: cur === name });
  const out: MenuEntry[] = [rad('paragraph', 'Paragraph'), ...HEADINGS.map((n) => rad(`heading-${n}`, `Heading ${n}`)), rad('quote', 'Quote'), rad('code-block', 'Code block'),
    { type: 'sep' }, { type: 'label', label: 'Callouts' }, ...['note', 'tip', 'important', 'warning', 'caution'].map((k) => entry(`callout-${k}`))];
  if (withLists) out.push({ type: 'sep' }, { type: 'label', label: 'Lists' }, rad('bullet-list', 'Bullet list'), rad('numbered-list', 'Numbered list'), rad('task-list', 'Task list'));
  if (e.isActive('codeBlock') || e.isActive('alert')) out.push({ type: 'sep' }, entry('turn-into-paragraph', { icon: e.isActive('alert') ? 'close' : 'circle-slash' }));
  return out;
}

export const exportEntries = (): MenuEntry[] => [entry('export-word'), entry('export-pdf'), entry('export-html')];

const TABLE_ROW = ['row-insert-above', 'row-insert-below', 'row-move-up', 'row-move-down', 'row-delete'];
const TABLE_COL = ['column-insert-left', 'column-insert-right', 'column-move-left', 'column-move-right', 'column-delete'];
const TABLE_TBL = ['sort-az', 'sort-za', 'header-row', 'export-csv', 'clear-cells'];
export function tableEntries(): MenuEntry[] {
  return [{ type: 'label', label: 'Row' }, ...TABLE_ROW.map((i) => entry(i)), { type: 'sep' }, { type: 'label', label: 'Column' }, ...TABLE_COL.map((i) => entry(i)),
    { type: 'sep' }, { type: 'label', label: 'Table' }, ...TABLE_TBL.map((i) => entry(i)), { type: 'sep' }, entry('table-delete')];
}

/** Insert block / slash menu: grouped sections, or one flat ranked list with matched letters emphasised once there is a query. */
export function insertEntries(query: string, surface: 'blockMenu' | 'slash' = 'blockMenu'): MenuEntry[] {
  if (query.trim()) {
    return searchCommands(surface, query).map((c) => entry(c, { match: fuzzyMatch(query, c.label)?.indexes ?? [] }));
  }
  const out: MenuEntry[] = [];
  let group = '';
  for (const c of commandsFor(surface)) {
    if (c.group !== group) { if (group) out.push({ type: 'sep' }); out.push({ type: 'label', label: c.group }); group = c.group; }
    out.push(entry(c));
  }
  return out;
}

export function openInsertMenu(anchor: HTMLElement | { x: number; y: number }, surface: 'blockMenu' | 'slash' = 'blockMenu', initialQuery = ''): void {
  openMenu(anchor, insertEntries(initialQuery, surface), { className: 'ui-slash', initialQuery, search: { placeholder: 'Search blocks', source: (q) => insertEntries(q, surface) } });
}

export function blockHandleEntries(): MenuEntry[] {
  return [{ label: 'Turn into', icon: 'symbol-property', submenu: paragraphEntries(true) }, entry('duplicate-block'), entry('move-block-up'), entry('move-block-down'),
    entry('copy-block-link'), entry('block-properties'), { type: 'sep' }, entry('delete-block')];
}

export const appEntries = (): MenuEntry[] => [entry('toggle-dark-mode', { radio: true, checked: document.body.dataset.theme === 'dark' }), { type: 'sep' }, entry('show-in-graph'), entry('settings'), entry('about')];

export function contextEntries(spell?: { word: string; suggestions: string[]; replace: (w: string) => void; ignore: () => void; add: () => void }): MenuEntry[] {
  const ctx = inContext();
  const out: MenuEntry[] = [];
  if (spell) {
    out.push(...spell.suggestions.slice(0, 5).map((s): MenuEntry => ({ label: s, icon: 'replace', run: () => spell.replace(s) })));
    out.push({ type: 'sep' }, { label: 'Ignore all', icon: 'eye-closed', run: spell.ignore }, { label: 'Add to dictionary', icon: 'add', run: spell.add }, { type: 'sep' });
  }
  const sel = !editor().state.selection.empty;
  out.push({ label: 'Cut', icon: 'gap:cut', shortcut: 'Mod+X', disabled: !sel, run: () => void document.execCommand('cut') },
    { label: 'Copy', icon: 'copy', shortcut: 'Mod+C', disabled: !sel, run: () => void document.execCommand('copy') },
    { label: 'Paste', icon: 'clippy', shortcut: 'Mod+V', run: () => void navigator.clipboard.readText().then((t) => editor().chain().focus().insertContent(t).run()) },
    { type: 'sep' }, entry('copy-markdown', { disabled: !sel, reason: sel ? undefined : 'Select text first' }), entry('paste-markdown'), { type: 'sep' });
  if (ctx === 'table') out.push({ label: 'Row', icon: 'gap:table-row-insert-below', submenu: TABLE_ROW.map((i) => entry(i)) }, { label: 'Column', icon: 'gap:table-column-insert-right', submenu: TABLE_COL.map((i) => entry(i)) },
    { label: 'Table', icon: 'table', submenu: [...TABLE_TBL.map((i) => entry(i)), { type: 'sep' } as MenuEntry, entry('table-delete')] }, { type: 'sep' });
  else if (ctx === 'image') out.push(...commandsFor('context', 'image').map((c) => entry(c)), { type: 'sep' });
  else out.push(entry('link'), entry('insert-emoji'), entry('block-properties'), { type: 'sep' }, entry('clear-formatting'), entry('delete-selection', { disabled: !sel }));
  return out;
}

export function openContextMenu(x: number, y: number, spell?: Parameters<typeof contextEntries>[0]): void {
  if (!S.session) return;
  openMenu({ x, y }, contextEntries(spell));
}
