import { duplicateBlock, deleteBlock, moveBlock, currentBlockIndex } from '../core/blockOps';
import { moveColumn, moveRow, clearCells, sortTableByColumn, tableToCsv } from '../core/tableOps';
import { SLASH_ITEMS } from '../core/slash';
import { slugify } from '../core/vault/text';
import { D2_STARTER, DOT_STARTER, OFK_STARTER } from '../core/editors/templates';
import { removeHardLineBreaks } from '../core/textOps';
import { WebviewToHost } from '../shared/messages';
import type { HostCommand } from '../shared/messages';
import { notify } from './components/notify';
import { openColourGrid } from './components/swatches';
import { openTablePicker } from './components/tablePicker';
import { $, editor, post, S } from './state';

/** Late-bound UI entry points (set by main) so command implementations do not import the features that call them. */
export const hooks = {
  openFind: () => {}, toggleSource: () => {}, toggleInspector: () => {}, openLinkDialog: (_mode?: 'url' | 'file' | 'heading') => {},
  openEmoji: (_at?: HTMLElement) => {}, openTableSize: () => {}, exportDoc: (_f: 'html' | 'pdf' | 'docx') => {}, load: (_md: string) => {},
  openAbout: () => {}, openNewFile: (_k: import('../core/editors/templates').NewFileKind) => {}, pickImage: () => {}, editImageAlt: () => {},
};

const hostCmd = (command: HostCommand) => post({ type: WebviewToHost.RUN_COMMAND, command });
const fromSlash = (label: string) => SLASH_ITEMS.find((i) => i.label === label)!.insert;
const insertSlash = (label: string) => {
  const it = fromSlash(label);
  const c = editor().chain().focus();
  typeof it === 'string' ? c.insertContent(it, { contentType: 'markdown' }).run() : c.insertContent(it).run();
};
const insertFence = (lang: string, body: string) => void editor().chain().focus().insertContent(`\`\`\`${lang}\n${body}\`\`\`\n`, { contentType: 'markdown' }).run();
const CALLOUT = (kind: string) => () => editor().chain().focus().wrapIn('alert', { kind }).run();

export async function copyAsMarkdown(): Promise<void> {
  const e = editor();
  const { from, to, empty } = e.state.selection;
  const nodes = (empty ? e.state.doc.content : e.state.doc.slice(from, to).content).toJSON() as any[];
  const blocks = nodes.map((n) => (n.type === 'text' ? { type: 'paragraph', content: [n] } : n));
  await navigator.clipboard.writeText(e.markdown!.serialize({ type: 'doc', content: blocks }));
  notify({ tone: 'success', message: 'Copied as Markdown' });
}
export async function pasteAsMarkdown(): Promise<void> {
  editor().chain().focus().insertContent(await navigator.clipboard.readText(), { contentType: 'markdown' }).run();
}
export function joinLines(): void {
  const next = removeHardLineBreaks(S.session!.serialize());
  hooks.load(next);
  post({ type: WebviewToHost.EDIT, markdown: next });
}

type Run = (anchor?: HTMLElement) => void;
const RUNS: Record<string, Run> = {
  paragraph: () => editor().chain().focus().setParagraph().run(),
  'heading-1': () => editor().chain().focus().setHeading({ level: 1 }).run(), 'heading-2': () => editor().chain().focus().setHeading({ level: 2 }).run(),
  'heading-3': () => editor().chain().focus().setHeading({ level: 3 }).run(), 'heading-4': () => editor().chain().focus().setHeading({ level: 4 }).run(),
  'heading-5': () => editor().chain().focus().setHeading({ level: 5 }).run(),
  quote: () => editor().chain().focus().toggleBlockquote().run(),
  'callout-note': CALLOUT('NOTE'), 'callout-warning': CALLOUT('WARNING'), 'callout-tip': CALLOUT('TIP'), 'callout-important': CALLOUT('IMPORTANT'), 'callout-caution': CALLOUT('CAUTION'),
  'code-block': () => editor().chain().focus().toggleCodeBlock().run(),
  divider: () => editor().chain().focus().setHorizontalRule().run(),
  'bullet-list': () => editor().chain().focus().toggleBulletList().run(), 'numbered-list': () => editor().chain().focus().toggleOrderedList().run(),
  'task-list': () => editor().chain().focus().toggleTaskList().run(),
  'insert-image': () => hooks.pickImage(), 'insert-file-link': () => hooks.openLinkDialog('file'), 'insert-emoji': (a) => hooks.openEmoji(a),
  'insert-mermaid': () => insertSlash('Mermaid diagram'), 'insert-vega-lite': () => insertSlash('Vega-Lite chart'),
  table: (a) => (a ? openTablePicker(a, (cols, rows) => editor().chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run(), () => hooks.openTableSize())
    : void editor().chain().focus().insertTable({ rows: 2, cols: 3, withHeaderRow: true }).run()),
  'insert-spreadsheet': () => hooks.openNewFile('spreadsheet'),
  'insert-drawing': () => hooks.openNewFile('drawing'),
  'insert-bpmn': () => hooks.openNewFile('bpmn'),
  'insert-openflow-canvas': () => hooks.openNewFile('openflow'),
  'insert-openflow-diagram': () => insertFence('ofk', OFK_STARTER),
  'insert-d2': () => insertFence('d2', D2_STARTER),
  'insert-dot': () => insertFence('dot', DOT_STARTER),
  'insert-panel': () => insertSlash('Panels'), link: () => hooks.openLinkDialog(), 'wiki-link': () => void editor().chain().focus().insertContent('[[').run(), toc: () => insertSlash('Table of contents'),
  bold: () => editor().chain().focus().toggleBold().run(), italic: () => editor().chain().focus().toggleItalic().run(),
  underline: () => editor().chain().focus().toggleUnderline().run(), strike: () => editor().chain().focus().toggleStrike().run(),
  'inline-code': () => editor().chain().focus().toggleCode().run(), highlight: () => editor().chain().focus().toggleHighlight().run(),
  'text-colour': (a) => openColourGrid(a ?? $('toolbar'), editor().getAttributes('textColor').color ?? null, (hex) => void (hex ? editor().chain().focus().setMark('textColor', { color: hex }).run() : editor().chain().focus().unsetMark('textColor').run())),
  'clear-formatting': () => editor().chain().focus().unsetAllMarks().clearNodes().run(),
  'copy-markdown': () => void copyAsMarkdown(), 'paste-markdown': () => void pasteAsMarkdown(), 'join-lines': joinLines,
  'row-insert-above': () => editor().chain().focus().addRowBefore().run(), 'row-insert-below': () => editor().chain().focus().addRowAfter().run(),
  'row-move-up': () => void moveRow(editor(), -1), 'row-move-down': () => void moveRow(editor(), 1), 'row-delete': () => editor().chain().focus().deleteRow().run(),
  'column-insert-left': () => editor().chain().focus().addColumnBefore().run(), 'column-insert-right': () => editor().chain().focus().addColumnAfter().run(),
  'column-move-left': () => void moveColumn(editor(), -1), 'column-move-right': () => void moveColumn(editor(), 1), 'column-delete': () => editor().chain().focus().deleteColumn().run(),
  'sort-az': () => void sortTableByColumn(editor(), true), 'sort-za': () => void sortTableByColumn(editor(), false),
  'header-row': () => editor().chain().focus().toggleHeaderRow().run(),
  'export-csv': () => { const csv = tableToCsv(editor()); if (csv) void navigator.clipboard.writeText(csv).then(() => notify({ tone: 'success', message: 'Table copied as CSV' })); },
  'clear-cells': () => void clearCells(editor()), 'table-delete': () => editor().chain().focus().deleteTable().run(),
  'image-edit-alt': () => hooks.editImageAlt(),
  'image-show-as-link': () => { const a = editor().getAttributes('image'); editor().chain().focus().deleteSelection().insertContent(`[${a.alt ?? a.src}](${a.src})`, { contentType: 'markdown' }).run(); },
  'image-reveal': () => notify({ tone: 'info', message: 'Reveal in explorer is not available for this image yet.' }),
  'image-delete': () => editor().chain().focus().deleteSelection().run(),
  'duplicate-block': () => void duplicateBlock(editor()), 'move-block-up': () => void moveBlock(editor(), -1), 'move-block-down': () => void moveBlock(editor(), 1),
  'delete-block': () => void deleteBlock(editor()),
  'copy-block-link': () => {
    const n = editor().state.doc.child(currentBlockIndex(editor()));
    if (n.type.name !== 'heading') return notify({ tone: 'warning', message: 'Only headings can be linked to.' });
    void navigator.clipboard.writeText(`[[${S.fileName.replace(/\.(md|markdown)$/i, '')}#${n.textContent}]]`).then(() => notify({ tone: 'success', message: `Copied link to #${slugify(n.textContent)}` }));
  },
  'block-properties': () => notify({ tone: 'info', message: 'This block has no extra properties.' }),
  'delete-selection': () => editor().chain().focus().deleteSelection().run(),
  'turn-into-paragraph': () => editor().chain().focus().clearNodes().run(),
  'export-word': () => hooks.exportDoc('docx'), 'export-pdf': () => hooks.exportDoc('pdf'), 'export-html': () => hooks.exportDoc('html'),
  undo: () => editor().chain().focus().undo().run(), redo: () => editor().chain().focus().redo().run(),
  save: () => hostCmd('save'), 'save-to-git': () => hostCmd('saveToGit'),
  'open-as-text': () => post({ type: WebviewToHost.OPEN_AS_TEXT, target: '.' }),
  'copy-file-link': () => void navigator.clipboard.writeText(S.fileName).then(() => notify({ tone: 'success', message: 'Copied file name' })),
  present: () => hostCmd('startPresentation'), 'properties-toggle': () => hooks.toggleInspector(), find: () => hooks.openFind(), 'toggle-source': () => hooks.toggleSource(),
  'show-in-graph': () => hostCmd('openGraph'), settings: () => hostCmd('openSettings'),
  'toggle-dark-mode': () => { const next = document.body.dataset.theme === 'dark' ? 'light' : 'dark'; document.body.dataset.theme = next; if (S.settings) S.settings.theme = next; hostCmd('toggleTheme'); }, about: () => hooks.openAbout(),
};

export function runCommand(id: string, anchor?: HTMLElement): void {
  const run = RUNS[id];
  if (!run) return notify({ tone: 'warning', message: `Command not available: ${id}` });
  run(anchor);
}
export const hasRun = (id: string) => id in RUNS;
