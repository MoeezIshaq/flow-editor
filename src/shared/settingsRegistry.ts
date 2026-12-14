/** Single source of truth for settings. package.json configuration is generated from this. */
export const PREFIX = 'flowEditor';

type Def = { type: 'string' | 'number' | 'boolean'; default: string | number | boolean; description: string; enum?: string[]; minimum?: number; maximum?: number; scope?: 'machine' };

export const SETTINGS = {
  theme: { type: 'string', default: 'light', enum: ['light', 'dark'], description: 'Editor colour mode, independent of the VS Code theme.' },
  themeFamily: { type: 'string', default: 'flow', enum: ['flow', 'github', 'catppuccin', 'rose-pine', 'tokyo-night', 'solarized', 'sepia', 'rosewood'], description: 'Theme family.' },
  editorZoomLevel: { type: 'number', default: 1, minimum: 0.7, maximum: 1.5, description: 'Editor zoom.' },
  editorWidth: { type: 'number', default: 1920, minimum: 600, maximum: 2560, description: 'Maximum editor content width in px.' },
  showSelectionToolbar: { type: 'boolean', default: false, description: 'Show a floating toolbar over selected text.' },
  tocMaxDepth: { type: 'number', default: 3, minimum: 1, maximum: 6, description: 'Deepest heading level shown in the Outline.' },
  codeBlockWrap: { type: 'boolean', default: true, description: 'Wrap long lines in code blocks.' },
  chromePath: { type: 'string', default: '', scope: 'machine', description: 'Chrome/Chromium executable for PDF export (auto-detected when empty).' },
  'tools.d2Path': { type: 'string', default: '', scope: 'machine', description: 'Path to the d2 executable (uses PATH when empty).' },
  'tools.dotPath': { type: 'string', default: '', scope: 'machine', description: 'Path to the Graphviz dot executable (uses PATH when empty).' },
  'indexer.enabled': { type: 'boolean', default: true, description: 'Index markdown files in the background for backlinks, search and the graph.' },
  'linkGuardian.autoFixOnRename': { type: 'boolean', default: true, description: 'Rewrite markdown links when a file is renamed or moved.' },
  'linkGuardian.warnOnDelete': { type: 'boolean', default: true, description: 'Warn when deleting a file that other notes link to.' },
  'linkGuardian.headingRenameRepair': { type: 'boolean', default: true, description: 'Repair links to a heading when it is renamed and the note is saved.' },
  'linkGuardian.ignore': { type: 'string', default: 'node_modules\ndist\nbuild\n.git\n.claude\n.github\nvendor', description: 'Folders to skip, one per line.' },
  presentationDividerType: { type: 'string', default: 'hr', enum: ['hr', 'h1', 'h12', 'none'], description: 'How a document is split into slides.' },
  presentationFontSize: { type: 'number', default: 1, minimum: 0.5, maximum: 3, description: 'Presentation font scale.' },
  presentationPageWidthPct: { type: 'number', default: 100, minimum: 40, maximum: 100, description: 'Slide width as a percentage of the window.' },
  'tools.markitdownPath': { type: 'string', default: '', scope: 'machine', description: 'Path to the markitdown executable (uses PATH when empty).' },
  'pdf.preRenderPages': { type: 'number', default: 3, minimum: 1, maximum: 20, description: 'Pages rendered immediately when a PDF opens; the rest render as you scroll.' },
  mediaPathBase: { type: 'string', default: 'sameNameFolder', enum: ['sameNameFolder', 'relativeToDocument', 'workspaceFolder'], description: 'Where pasted and dropped images are saved.' },
  mediaPath: { type: 'string', default: 'media', description: 'Media folder name (used by relativeToDocument and workspaceFolder).' },
  'imageResize.skipWarning': { type: 'boolean', default: false, description: 'Do not warn about very large images.' },
  preserveHtmlComments: { type: 'boolean', default: true, description: 'Keep HTML comments when saving.' },
} satisfies Record<string, Def>;

export type SettingKey = keyof typeof SETTINGS;
export type FlowSettings = { [K in SettingKey]: (typeof SETTINGS)[K]['default'] extends infer D ? (D extends string ? string : D extends number ? number : boolean) : never };

export const defaults = (): FlowSettings =>
  Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [k, v.default])) as FlowSettings;

export function toConfigurationSchema() {
  return {
    title: 'Flow Editor',
    properties: Object.fromEntries(Object.entries(SETTINGS).map(([k, v]) => [`${PREFIX}.${k}`, { ...v }])),
  };
}
