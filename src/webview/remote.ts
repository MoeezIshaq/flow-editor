import { WebviewToHost } from '../shared/messages';
import type { SheetData } from '../shared/messages';
import { post } from './state';

/** Requests the host answers asynchronously: D2/Graphviz rendering (needs the installed CLIs) and spreadsheet file data. */
let nextId = 0;
const renders = new Map<number, { resolve: (svg: string) => void; reject: (e: Error) => void }>();
const sheetWaiters = new Map<string, ((d: SheetData) => void)[]>();

export function renderRemote(lang: string, source: string): Promise<string> {
  const id = ++nextId;
  post({ type: WebviewToHost.RENDER_DIAGRAM, id, lang, source });
  return new Promise((resolve, reject) => {
    renders.set(id, { resolve, reject });
    setTimeout(() => { if (renders.delete(id)) reject(new Error('The diagram tool did not answer in time.')); }, 30_000);
  });
}
export function diagramResult(id: number, ok: boolean, svg?: string, error?: string): void {
  const w = renders.get(id);
  renders.delete(id);
  if (w) ok ? w.resolve(svg ?? '') : w.reject(new Error(error ?? 'Rendering failed.'));
}

export function requestSheet(path: string): Promise<SheetData> {
  return new Promise((resolve) => {
    const list = sheetWaiters.get(path) ?? [];
    list.push(resolve);
    sheetWaiters.set(path, list);
    if (list.length === 1) post({ type: WebviewToHost.SHEET_REQUEST, path });
  });
}
export function sheetResult(path: string, data: SheetData): void {
  const list = sheetWaiters.get(path) ?? [];
  sheetWaiters.delete(path);
  list.forEach((r) => r(data));
}
