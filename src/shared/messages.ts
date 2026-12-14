import type { FlowSettings } from './settingsRegistry';
/** Typed host <-> webview contract. Never post raw strings; use these types. */
export const WebviewToHost = { READY: 'READY', EDIT: 'EDIT', SOURCE_REQUEST: 'SOURCE_REQUEST' } as const;
export const HostToWebview = { UPDATE: 'UPDATE', SAVED: 'SAVED', SETTINGS_UPDATE: 'SETTINGS_UPDATE' } as const;

export type ToHost =
  | { type: typeof WebviewToHost.READY }
  | { type: typeof WebviewToHost.EDIT; markdown: string }
  | { type: typeof WebviewToHost.SOURCE_REQUEST };

export type ToWebview =
  | { type: typeof HostToWebview.UPDATE; markdown: string; baseUri: string }
  | { type: typeof HostToWebview.SAVED }
  | { type: typeof HostToWebview.SETTINGS_UPDATE; settings: FlowSettings };
