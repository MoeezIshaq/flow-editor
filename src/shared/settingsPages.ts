/** Settings panel structure: pages, and a label + help text for every setting. */
export interface Page { id: string; label: string; icon: string; keys: string[] }

export const PAGES: Page[] = [
  { id: 'editor', label: 'Editor', icon: 'edit', keys: ['theme', 'themeFamily', 'editorZoomLevel', 'editorWidth', 'tocMaxDepth', 'codeBlockWrap', 'preserveHtmlComments', 'showSelectionToolbar', 'presentationDividerType', 'presentationFontSize', 'presentationPageWidthPct'] },
  { id: 'media', label: 'Media', icon: 'file-media', keys: ['mediaPathBase', 'mediaPath', 'imageResize.skipWarning'] },
  { id: 'export', label: 'Export', icon: 'export', keys: ['chromePath', 'tools.markitdownPath'] },
  { id: 'index', label: 'Index (graph)', icon: 'graph', keys: ['indexer.enabled', 'linkGuardian.autoFixOnRename', 'linkGuardian.warnOnDelete', 'linkGuardian.headingRenameRepair', 'linkGuardian.ignore'] },
  { id: 'mcp', label: 'MCP', icon: 'server-process', keys: [] },
  { id: 'doctor', label: 'Doctor', icon: 'pulse', keys: ['tools.d2Path', 'tools.dotPath', 'pdf.preRenderPages'] },
];

export const LABELS: Record<string, { label: string; help: string }> = {
  theme: { label: 'Mode', help: 'Light or dark, independent of the VS Code theme.' },
  themeFamily: { label: 'Theme family', help: 'Colour palette used by the editor.' },
  editorZoomLevel: { label: 'Editor zoom', help: 'Scales document text between 70% and 150%.' },
  editorWidth: { label: 'Editor width', help: 'Maximum width of the document column in pixels (600 to 2560).' },
  tocMaxDepth: { label: 'Outline depth', help: 'Deepest heading level shown in the Outline tab (1 to 6).' },
  codeBlockWrap: { label: 'Wrap code blocks', help: 'Wrap long lines in code blocks instead of scrolling.' },
  preserveHtmlComments: { label: 'Preserve HTML comments', help: 'Keep <!-- comments --> when a note is saved.' },
  showSelectionToolbar: { label: 'Selection toolbar (beta)', help: 'Show a floating toolbar over selected text.' },
  presentationDividerType: { label: 'Slide divider', help: 'How a note is split into slides: rule, heading level, or not at all.' },
  presentationFontSize: { label: 'Presentation font size', help: 'Text scale in presentation mode.' },
  presentationPageWidthPct: { label: 'Presentation width', help: 'Slide width as a percentage of the window.' },
  mediaPathBase: { label: 'Media location', help: 'Where pasted and dropped images are saved.' },
  mediaPath: { label: 'Media folder name', help: 'Folder used by the relative and workspace media locations.' },
  'imageResize.skipWarning': { label: 'Skip large-image warning', help: 'Do not warn about images over 2 MB.' },
  chromePath: { label: 'Chrome path', help: 'Chrome or Chromium used for PDF export. Auto-detected when empty.' },
  'tools.markitdownPath': { label: 'markitdown path', help: 'Executable used by Convert to Markdown. Uses PATH when empty.' },
  'indexer.enabled': { label: 'Background index', help: 'Index notes for backlinks, search and the graph.' },
  'linkGuardian.autoFixOnRename': { label: 'Fix links on rename', help: 'Rewrite links when a file is renamed or moved.' },
  'linkGuardian.warnOnDelete': { label: 'Warn on delete', help: 'Warn when deleting a file that other notes link to.' },
  'linkGuardian.headingRenameRepair': { label: 'Repair heading links', help: 'Fix links to a heading when it is renamed and the note is saved.' },
  'linkGuardian.ignore': { label: 'Ignored folders', help: 'Folders skipped by the index, one per line.' },
  'tools.d2Path': { label: 'd2 path', help: 'Executable for D2 diagrams. Uses PATH when empty.' },
  'tools.dotPath': { label: 'Graphviz dot path', help: 'Executable for Graphviz diagrams. Uses PATH when empty.' },
  'pdf.preRenderPages': { label: 'PDF pre-rendered pages', help: 'Pages rendered immediately when a PDF opens.' },
};

export const pageOf = (key: string): string | undefined => PAGES.find((p) => p.keys.includes(key))?.id;

export function matchesSearch(key: string, q: string): boolean {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  const l = LABELS[key];
  return [key, l?.label, l?.help].some((x) => x?.toLowerCase().includes(s));
}

/** Messages between the Settings panel webview and the host. */
export type SettingsToHost = { type: 'READY' } | { type: 'SET'; key: string; value: unknown } | { type: 'RUN'; command: 'registerMcp' | 'doctor' };
export type DoctorCheck = { id: string; label: string; ok: boolean; detail: string };
export type SettingsToWebview =
  | { type: 'STATE'; values: Record<string, unknown>; workspaceModified: string[] }
  | { type: 'SAVED'; key: string }
  | { type: 'DOCTOR'; checks: DoctorCheck[] };
