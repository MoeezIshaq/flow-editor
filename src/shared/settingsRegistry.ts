/** Single source of truth for settings. package.json configuration is generated from this. */
export const PREFIX = 'flowEditor';

type Def = { type: 'string' | 'number' | 'boolean'; default: string | number | boolean; description: string; enum?: string[]; minimum?: number; maximum?: number };

export const SETTINGS = {
  theme: { type: 'string', default: 'light', enum: ['light', 'dark'], description: 'Editor colour mode, independent of the VS Code theme.' },
  themeFamily: { type: 'string', default: 'flow', enum: ['flow', 'github', 'catppuccin', 'rose-pine', 'tokyo-night', 'solarized', 'sepia', 'rosewood'], description: 'Theme family.' },
  editorZoomLevel: { type: 'number', default: 1, minimum: 0.7, maximum: 1.5, description: 'Editor zoom.' },
  editorWidth: { type: 'number', default: 1920, minimum: 600, maximum: 2560, description: 'Maximum editor content width in px.' },
  showSelectionToolbar: { type: 'boolean', default: false, description: 'Show a floating toolbar over selected text.' },
  codeBlockWrap: { type: 'boolean', default: true, description: 'Wrap long lines in code blocks.' },
  chromePath: { type: 'string', default: '', description: 'Chrome/Chromium executable for PDF export (auto-detected when empty).' },
  'tools.d2Path': { type: 'string', default: '', description: 'Path to the d2 executable (uses PATH when empty).' },
  'tools.dotPath': { type: 'string', default: '', description: 'Path to the Graphviz dot executable (uses PATH when empty).' },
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
