import type { DocumentSession } from '../core/document';
import type { ToHost } from '../shared/messages';
import type { FlowSettings } from '../shared/settingsRegistry';

declare function acquireVsCodeApi(): { postMessage(m: ToHost): void };
const api = acquireVsCodeApi();
export const post = (m: ToHost) => api.postMessage(m);

/** Mutable webview state, shared by the feature modules. */
export const S = {
  session: null as DocumentSession | null,
  noteNames: [] as string[],
  backlinks: [] as string[],
  updatedAt: undefined as number | undefined,
  sourceMode: false,
  baseUri: '',
  settings: null as FlowSettings | null,
  fileName: '',
};

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
export const isMac = /Mac|iPhone|iPad/i.test(typeof navigator === 'undefined' ? '' : navigator.platform);
export const editor = () => S.session!.editor;
export const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

/** Caret rectangle, or the editor's own corner when the layout engine cannot say (tests). */
export function caretRect(pos?: number): { left: number; right: number; top: number; bottom: number } {
  const e = S.session!.editor;
  try { return e.view.coordsAtPos(pos ?? e.state.selection.from); } catch { return { left: 0, right: 0, top: 0, bottom: 0 }; }
}
