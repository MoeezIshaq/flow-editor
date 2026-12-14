import type { FlowSettings } from './settingsRegistry';
/** Typed host <-> webview contract. Never post raw strings; use these types. */
export const WebviewToHost = { READY: 'READY', EDIT: 'EDIT', SOURCE_REQUEST: 'SOURCE_REQUEST', EXPORT_PAYLOAD: 'EXPORT_PAYLOAD', OPEN_LINK: 'OPEN_LINK', IMAGE_UPLOAD: 'IMAGE_UPLOAD' } as const;
export const HostToWebview = { UPDATE: 'UPDATE', SAVED: 'SAVED', SETTINGS_UPDATE: 'SETTINGS_UPDATE', EXPORT_REQUEST: 'EXPORT_REQUEST', NOTES: 'NOTES', IMAGE_SAVED: 'IMAGE_SAVED' } as const;

export type ToHost =
  | { type: typeof WebviewToHost.READY }
  | { type: typeof WebviewToHost.EDIT; markdown: string }
  | { type: typeof WebviewToHost.SOURCE_REQUEST }
  | { type: typeof WebviewToHost.OPEN_LINK; target: string }
  | { type: typeof WebviewToHost.IMAGE_UPLOAD; name: string; base64: string }
  | { type: typeof WebviewToHost.EXPORT_PAYLOAD; format: ExportFormat; doc: unknown; diagrams: Record<string, string> };

export type ToWebview =
  | { type: typeof HostToWebview.UPDATE; markdown: string; baseUri: string }
  | { type: typeof HostToWebview.SAVED }
  | { type: typeof HostToWebview.SETTINGS_UPDATE; settings: FlowSettings }
  | { type: typeof HostToWebview.EXPORT_REQUEST; format: ExportFormat }
  | { type: typeof HostToWebview.NOTES; names: string[] }
  | { type: typeof HostToWebview.IMAGE_SAVED; src: string; alt: string; warning?: string };

export type ExportFormat = 'html' | 'pdf' | 'docx';
