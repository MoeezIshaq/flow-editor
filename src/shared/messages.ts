import type { FlowSettings } from './settingsRegistry';
import type { NewFileKind } from '../core/editors/templates';
/** Typed host <-> webview contract. Never post raw strings; use these types. */
export const WebviewToHost = { READY: 'READY', EDIT: 'EDIT', SOURCE_REQUEST: 'SOURCE_REQUEST', EXPORT_PAYLOAD: 'EXPORT_PAYLOAD', OPEN_LINK: 'OPEN_LINK', IMAGE_UPLOAD: 'IMAGE_UPLOAD', RUN_COMMAND: 'RUN_COMMAND', PREVIEW_REQUEST: 'PREVIEW_REQUEST', STATS: 'STATS', CREATE_FILE: 'CREATE_FILE', RENDER_DIAGRAM: 'RENDER_DIAGRAM', SHEET_REQUEST: 'SHEET_REQUEST', SHEET_WRITE: 'SHEET_WRITE', OPEN_AS_TEXT: 'OPEN_AS_TEXT' } as const;
export const HostToWebview = { UPDATE: 'UPDATE', SAVED: 'SAVED', SETTINGS_UPDATE: 'SETTINGS_UPDATE', EXPORT_REQUEST: 'EXPORT_REQUEST', NOTES: 'NOTES', IMAGE_SAVED: 'IMAGE_SAVED', PREVIEW: 'PREVIEW', DIRTY: 'DIRTY', FILE_CREATED: 'FILE_CREATED', DIAGRAM_RESULT: 'DIAGRAM_RESULT', SHEET_DATA: 'SHEET_DATA' } as const;

export type ToHost =
  | { type: typeof WebviewToHost.READY }
  | { type: typeof WebviewToHost.EDIT; markdown: string }
  | { type: typeof WebviewToHost.SOURCE_REQUEST }
  | { type: typeof WebviewToHost.OPEN_LINK; target: string }
  | { type: typeof WebviewToHost.IMAGE_UPLOAD; name: string; base64: string }
  | { type: typeof WebviewToHost.RUN_COMMAND; command: HostCommand }
  | { type: typeof WebviewToHost.PREVIEW_REQUEST; target: string }
  | { type: typeof WebviewToHost.STATS; words: number; readingMinutes: number }
  | { type: typeof WebviewToHost.SHEET_WRITE; path: string; sheets: import('../core/editors/xlsx').Sheets }
  | { type: typeof WebviewToHost.CREATE_FILE; kind: NewFileKind; name?: string }
  | { type: typeof WebviewToHost.RENDER_DIAGRAM; id: number; lang: string; source: string }
  | { type: typeof WebviewToHost.SHEET_REQUEST; path: string }
  | { type: typeof WebviewToHost.OPEN_AS_TEXT; target: string }
  | { type: typeof WebviewToHost.EXPORT_PAYLOAD; format: ExportFormat; doc: unknown; diagrams: Record<string, string> };

export type ToWebview =
  | { type: typeof HostToWebview.UPDATE; markdown: string; baseUri: string; updatedAt?: number; backlinks?: string[] }
  | { type: typeof HostToWebview.SAVED }
  | { type: typeof HostToWebview.SETTINGS_UPDATE; settings: FlowSettings }
  | { type: typeof HostToWebview.EXPORT_REQUEST; format: ExportFormat }
  | { type: typeof HostToWebview.NOTES; names: string[] }
  | { type: typeof HostToWebview.PREVIEW; target: string; preview: LinkPreview }
  | { type: typeof HostToWebview.DIRTY; dirty: boolean }
  | { type: typeof HostToWebview.FILE_CREATED; kind: NewFileKind; path: string; name: string }
  | { type: typeof HostToWebview.DIAGRAM_RESULT; id: number; ok: boolean; svg?: string; error?: string }
  | { type: typeof HostToWebview.SHEET_DATA; path: string; data: SheetData }
  | { type: typeof HostToWebview.IMAGE_SAVED; src: string; alt: string; warning?: string };

export type ExportFormat = 'html' | 'pdf' | 'docx';

/** The only host commands a webview may trigger. */
export type HostCommand = 'save' | 'saveToGit' | 'openGraph' | 'showBrokenLinks' | 'searchNotes' | 'startPresentation' | 'openSettings' | 'toggleTheme';
export const HOST_COMMANDS: Record<HostCommand, string> = {
  save: 'workbench.action.files.save',
  saveToGit: 'flowEditor.saveToGit',
  openSettings: 'flowEditor.openSettings',
  toggleTheme: 'flowEditor.toggleTheme',
  openGraph: 'flowEditor.openGraph',
  showBrokenLinks: 'flowEditor.showBrokenLinks',
  searchNotes: 'flowEditor.searchNotes',
  startPresentation: 'flowEditor.startPresentation',
};

export type LinkPreview =
  | { kind: 'markdown' | 'code'; path: string; text: string; truncated: boolean; language: string }
  | { kind: 'other'; path: string }
  | { kind: 'url'; url: string }
  | { kind: 'missing'; target: string }
  | { kind: 'blocked' };

export type SheetData = { ok: true; sheet: string; rows: string[][]; sheets?: import('../core/editors/xlsx').Sheets; fmt?: import('../core/editors/xlsx').SheetFmt; totalRows: number; truncated: boolean } | { ok: false; error: string; missing?: boolean };
