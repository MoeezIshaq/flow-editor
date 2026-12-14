/** Single source for labels, icons, shortcuts and surfaces. Toolbar, slash, block menus, context menus and the palette all derive from this. */
export type Surface = 'toolbar' | 'selection' | 'blockMenu' | 'slash' | 'blockHandle' | 'context' | 'palette' | 'more';
export const GROUP_ORDER = ['Text', 'Lists', 'Media', 'Diagrams', 'Data', 'References', 'Advanced', 'Turn into', 'Format', 'Table', 'Image', 'Block', 'Export', 'History', 'File', 'View', 'App'] as const;
export type Group = (typeof GROUP_ORDER)[number];

export interface Command {
  id: string; label: string; description?: string; group: Group; keywords: string[];
  icon: string; // codicon name, or a "gap:" icon drawn as SVG
  shortcut?: string; surfaces: Surface[]; contexts?: ('table' | 'image' | 'text' | 'embed')[]; danger?: true; disabledReason?: string;
}

const S = (s: string): Surface[] => s.split(',') as Surface[];
const c = (id: string, label: string, group: Group, icon: string, surfaces: string, extra: Partial<Command> = {}): Command =>
  ({ id, label, group, icon, keywords: [], surfaces: S(surfaces), ...extra });

export const COMMANDS: Command[] = [
  // Text
  c('paragraph', 'Paragraph', 'Text', 'gap:plain-text', 'blockMenu,slash'),
  c('heading-1', 'Heading 1', 'Text', 'gap:heading', 'blockMenu,slash', { shortcut: 'Mod+Alt+1', description: 'Large section heading', keywords: ['h1', 'title'] }),
  c('heading-2', 'Heading 2', 'Text', 'gap:heading', 'blockMenu,slash', { shortcut: 'Mod+Alt+2', keywords: ['h2'] }),
  c('heading-3', 'Heading 3', 'Text', 'gap:heading', 'blockMenu,slash', { shortcut: 'Mod+Alt+3', keywords: ['h3'] }),
  c('heading-4', 'Heading 4', 'Text', 'gap:heading', 'blockMenu', { shortcut: 'Mod+Alt+4' }),
  c('heading-5', 'Heading 5', 'Text', 'gap:heading', 'blockMenu', { shortcut: 'Mod+Alt+5' }),
  c('quote', 'Quote', 'Text', 'quote', 'toolbar,blockMenu,slash', { keywords: ['blockquote'] }),
  c('callout-note', 'Note callout', 'Text', 'info', 'blockMenu,slash', { keywords: ['alert'] }),
  c('callout-warning', 'Warning callout', 'Text', 'warning', 'blockMenu,slash', { keywords: ['alert'] }),
  c('callout-tip', 'Tip callout', 'Text', 'lightbulb', 'blockMenu,slash', { keywords: ['alert'] }),
  c('callout-important', 'Important callout', 'Text', 'megaphone', 'blockMenu,slash', { keywords: ['alert'] }),
  c('callout-caution', 'Caution callout', 'Text', 'flame', 'blockMenu,slash', { keywords: ['alert'] }),
  c('code-block', 'Code block', 'Text', 'file-code', 'toolbar,blockMenu,slash', { shortcut: 'Mod+Alt+C', keywords: ['fence'] }),
  c('divider', 'Divider', 'Text', 'gap:horizontal-rule', 'blockMenu,slash', { keywords: ['hr', 'rule'] }),
  // Lists
  c('bullet-list', 'Bullet list', 'Lists', 'list-unordered', 'toolbar,blockMenu,slash', { shortcut: 'Mod+Shift+8' }),
  c('numbered-list', 'Numbered list', 'Lists', 'list-ordered', 'toolbar,blockMenu,slash', { shortcut: 'Mod+Shift+7' }),
  c('task-list', 'Task list', 'Lists', 'tasklist', 'toolbar,blockMenu,slash', { shortcut: 'Mod+Shift+9', keywords: ['todo', 'checkbox'] }),
  // Media
  c('insert-image', 'Insert image', 'Media', 'file-media', 'toolbar,blockMenu,slash,context', { description: 'Pick or paste an image' }),
  c('insert-file-link', 'Insert file link', 'Media', 'file', 'blockMenu,slash'),
  c('insert-emoji', 'Insert emoji', 'Media', 'smiley', 'blockMenu,slash,context'),
  // Diagrams
  c('insert-mermaid', 'Insert Mermaid diagram', 'Diagrams', 'type-hierarchy', 'blockMenu,slash', { keywords: ['chart', 'flow'] }),
  c('insert-drawing', 'Insert drawing', 'Diagrams', 'edit', 'blockMenu,slash', { description: 'Creates a .excalidraw.svg and opens its editor', keywords: ['excalidraw', 'sketch'] }),
  c('insert-bpmn', 'Insert BPMN diagram', 'Diagrams', 'server-process', 'blockMenu,slash', { description: 'Creates a .bpmn file and opens its editor', keywords: ['process'] }),
  c('insert-openflow-diagram', 'Insert OpenFlow diagram', 'Diagrams', 'circuit-board', 'blockMenu,slash', { keywords: ['ofk', 'architecture'] }),
  c('insert-openflow-canvas', 'Insert OpenFlow canvas', 'Diagrams', 'project', 'blockMenu,slash', { description: 'Creates a .ofk canvas file', keywords: ['ofk'] }),
  c('insert-d2', 'Insert D2 diagram', 'Diagrams', 'symbol-structure', 'blockMenu,slash', { keywords: ['d2lang'] }),
  c('insert-dot', 'Insert dot diagram', 'Diagrams', 'graph-scatter', 'blockMenu,slash', { keywords: ['graphviz'] }),
  c('insert-vega-lite', 'Insert Vega-Lite chart', 'Diagrams', 'graph', 'blockMenu,slash', { keywords: ['plot'] }),
  // Data
  c('table', 'Insert table', 'Data', 'table', 'toolbar,blockMenu,slash', { keywords: ['grid'] }),
  c('insert-spreadsheet', 'Insert spreadsheet', 'Data', 'symbol-numeric', 'blockMenu,slash', { description: 'Creates a real .xlsx file and shows it as a card', keywords: ['excel', 'sheet', 'xlsx'] }),
  c('insert-panel', 'Insert panel', 'Data', 'layout', 'blockMenu,slash', { keywords: ['cards', 'columns'] }),
  // References
  c('link', 'Insert link', 'References', 'link', 'toolbar,selection,blockMenu,slash,context', { shortcut: 'Mod+K' }),
  c('wiki-link', 'Insert wiki link', 'References', 'bracket', 'blockMenu,slash', { keywords: ['note'] }),
  c('toc', 'Insert table of contents', 'References', 'list-tree', 'blockMenu,slash'),
  // Format
  c('bold', 'Bold', 'Format', 'bold', 'toolbar,selection', { shortcut: 'Mod+B' }),
  c('italic', 'Italic', 'Format', 'italic', 'toolbar,selection', { shortcut: 'Mod+I' }),
  c('underline', 'Underline', 'Format', 'gap:underline', 'toolbar,selection', { shortcut: 'Mod+U' }),
  c('strike', 'Strikethrough', 'Format', 'strikethrough', 'toolbar,selection', { shortcut: 'Mod+Shift+S' }),
  c('inline-code', 'Inline code', 'Format', 'code', 'toolbar,selection', { shortcut: 'Mod+E' }),
  c('highlight', 'Highlight', 'Format', 'paintcan', 'toolbar,selection', { shortcut: 'Mod+Shift+H' }),
  c('text-colour', 'Text colour', 'Format', 'symbol-color', 'toolbar,selection'),
  c('clear-formatting', 'Clear formatting', 'Format', 'clear-all', 'context,more', { shortcut: 'Mod+\\', danger: true }),
  c('copy-markdown', 'Copy as Markdown', 'Format', 'markdown', 'context,more,selection', { shortcut: 'Mod+Shift+C' }),
  c('paste-markdown', 'Paste as Markdown', 'Format', 'clippy', 'context,more', { shortcut: 'Mod+Shift+Alt+V' }),
  c('join-lines', 'Join wrapped lines', 'Format', 'gap:plain-text', 'more', { description: 'Unwrap hard line breaks in paragraphs' }),
  // Table
  c('row-insert-above', 'Insert row above', 'Table', 'gap:table-row-insert-above', 'context', { contexts: ['table'] }),
  c('row-insert-below', 'Insert row below', 'Table', 'gap:table-row-insert-below', 'context', { contexts: ['table'] }),
  c('row-move-up', 'Move row up', 'Table', 'arrow-up', 'context', { contexts: ['table'] }),
  c('row-move-down', 'Move row down', 'Table', 'arrow-down', 'context', { contexts: ['table'] }),
  c('row-delete', 'Delete row', 'Table', 'gap:table-row-delete', 'context', { contexts: ['table'], danger: true }),
  c('column-insert-left', 'Insert column left', 'Table', 'gap:table-column-insert-left', 'context', { contexts: ['table'] }),
  c('column-insert-right', 'Insert column right', 'Table', 'gap:table-column-insert-right', 'context', { contexts: ['table'] }),
  c('column-move-left', 'Move column left', 'Table', 'arrow-left', 'context', { contexts: ['table'] }),
  c('column-move-right', 'Move column right', 'Table', 'arrow-right', 'context', { contexts: ['table'] }),
  c('column-delete', 'Delete column', 'Table', 'gap:table-column-delete', 'context', { contexts: ['table'], danger: true }),
  c('sort-az', 'Sort A to Z', 'Table', 'gap:sort-az', 'context', { contexts: ['table'] }),
  c('sort-za', 'Sort Z to A', 'Table', 'gap:sort-za', 'context', { contexts: ['table'] }),
  c('header-row', 'Header row', 'Table', 'check', 'context', { contexts: ['table'] }),
  c('export-csv', 'Export as CSV…', 'Table', 'export', 'context', { contexts: ['table'] }),
  c('clear-cells', 'Clear cells', 'Table', 'eraser', 'context', { contexts: ['table'], danger: true }),
  c('table-delete', 'Delete table', 'Table', 'trash', 'context', { contexts: ['table'], danger: true }),
  // Image
  c('image-edit-alt', 'Edit alt text', 'Image', 'edit', 'context', { contexts: ['image'] }),
  c('image-show-as-link', 'Show as link', 'Image', 'link', 'context', { contexts: ['image'] }),
  c('image-reveal', 'Reveal in file explorer', 'Image', 'folder-opened', 'context', { contexts: ['image'] }),
  c('image-delete', 'Delete image', 'Image', 'trash', 'context', { contexts: ['image'], danger: true }),
  // Block
  c('duplicate-block', 'Duplicate block', 'Block', 'copy', 'blockHandle,more', { shortcut: 'Mod+D' }),
  c('move-block-up', 'Move block up', 'Block', 'arrow-up', 'blockHandle,more', { shortcut: 'Shift+Alt+Up' }),
  c('move-block-down', 'Move block down', 'Block', 'arrow-down', 'blockHandle,more', { shortcut: 'Shift+Alt+Down' }),
  c('copy-block-link', 'Copy link to block', 'Block', 'bookmark', 'blockHandle'),
  c('block-properties', 'Block properties', 'Block', 'settings', 'blockHandle,context', { shortcut: 'Alt+Enter' }),
  c('delete-block', 'Delete block', 'Block', 'trash', 'blockHandle', { danger: true }),
  c('delete-selection', 'Delete selection', 'Block', 'trash', 'context', { danger: true, contexts: ['text'] }),
  c('turn-into-paragraph', 'Turn into paragraph', 'Block', 'circle-slash', 'blockMenu'),
  // Export / History / File / View / App
  c('export-word', 'Export to Word', 'Export', 'file-binary', 'toolbar'),
  c('export-pdf', 'Export to PDF', 'Export', 'file-pdf', 'toolbar'),
  c('export-html', 'Export to HTML', 'Export', 'code', 'toolbar'),
  c('undo', 'Undo', 'History', 'discard', 'toolbar', { shortcut: 'Mod+Z' }),
  c('redo', 'Redo', 'History', 'redo', 'toolbar', { shortcut: 'Mod+Shift+Z' }),
  c('save', 'Save', 'File', 'save', 'toolbar', { shortcut: 'Mod+S' }),
  c('save-to-git', 'Save to Git', 'File', 'git-commit', 'toolbar', { shortcut: 'Mod+Alt+G' }),
  c('open-as-text', 'Open as text', 'File', 'go-to-file', 'toolbar'),
  c('copy-file-link', 'Copy link to this file', 'File', 'link', 'toolbar'),
  c('present', 'Start presentation', 'View', 'play', 'toolbar', { shortcut: 'Mod+Shift+Alt+P' }),
  c('properties-toggle', 'Document properties', 'View', 'layout-sidebar-right', 'toolbar'),
  c('find', 'Find and replace', 'View', 'search', 'context,more', { shortcut: 'Mod+F' }),
  c('toggle-source', 'Toggle source view', 'View', 'markdown', 'toolbar,more'),
  c('show-in-graph', 'Show in graph', 'App', 'graph', 'more'),
  c('toggle-dark-mode', 'Dark mode', 'App', 'color-mode', 'more'),
  c('settings', 'Settings', 'App', 'settings-gear', 'more'),
  c('about', 'About', 'App', 'question', 'more'),
];

export const isDestructiveName = (s: string): boolean => /\b(delete|remove|clear|discard|revert|reject)\b|^(delete|remove|clear|discard|revert|reject)-/i.test(s);

export function commandsFor(surface: Surface, context?: 'table' | 'image' | 'text' | 'embed'): Command[] {
  return COMMANDS
    .filter((x) => x.surfaces.includes(surface) && (!x.contexts || (context !== undefined && x.contexts.includes(context))))
    .sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group));
}

/** One helper per OS: symbols on macOS, words elsewhere. */
export function formatShortcut(sc: string, mac: boolean): string {
  const map: Record<string, [string, string]> = { Mod: ['⌘', 'Ctrl'], Shift: ['⇧', 'Shift'], Alt: ['⌥', 'Alt'], Up: ['↑', 'Up'], Down: ['↓', 'Down'], Enter: ['↵', 'Enter'] };
  const parts = sc.split('+').map((p) => (map[p] ? map[p][mac ? 0 : 1] : p));
  return mac ? parts.join('') : parts.join('+');
}

/** Skipped-letter match: every query letter appears in order. Lower score = better. */
export function fuzzyMatch(query: string, text: string): { score: number; indexes: number[] } | null {
  if (!query) return { score: 0, indexes: [] };
  const q = query.toLowerCase(), t = text.toLowerCase();
  const indexes: number[] = [];
  let from = 0;
  for (const ch of q) {
    const i = t.indexOf(ch, from);
    if (i < 0) return null;
    indexes.push(i);
    from = i + 1;
  }
  const gaps = indexes.reduce((s, v, i) => s + (i ? v - indexes[i - 1] - 1 : v), 0);
  return { score: gaps * 2 + indexes[0] + (t.startsWith(q) ? -5 : 0), indexes };
}

/** With a query the menu becomes one flat ranked list. */
export function searchCommands(surface: Surface, query: string): Command[] {
  return commandsFor(surface)
    .map((cmd) => ({ cmd, m: fuzzyMatch(query, cmd.label) ?? (cmd.keywords.some((k) => fuzzyMatch(query, k)) ? { score: 50, indexes: [] } : null) }))
    .filter((x): x is { cmd: Command; m: { score: number; indexes: number[] } } => !!x.m)
    .sort((a, b) => a.m.score - b.m.score || a.cmd.label.localeCompare(b.cmd.label))
    .map((x) => x.cmd);
}
