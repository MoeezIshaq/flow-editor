import { FileCard } from '../core/extensions/blocks';
import { serializeTable } from '../core/editors/sheet';
import { WebviewToHost } from '../shared/messages';
import type { SheetData } from '../shared/messages';
import { notify } from './components/notify';
import { ic } from './icons';
import { requestSheet } from './remote';
import { mountSheet } from './sheetGrid';
import { S, el, post } from './state';

const ICON: [RegExp, string, string][] = [
  [/\.(xlsx|csv|tsv)$/i, 'table', 'Open in spreadsheet panel'], [/\.bpmn$/i, 'server-process', 'Open BPMN editor'], [/\.excalidraw(\.svg)?$/i, 'edit', 'Open drawing editor'],
  [/\.pdf$/i, 'file-pdf', 'Open PDF'], [/\.ofk$/i, 'circuit-board', 'Open OpenFlow canvas'], [/\.(html?)$/i, 'code', 'Open file'], [/\.(d2|dot|gv)$/i, 'symbol-structure', 'Open diagram'],
];
const isSheet = (p: string) => /\.(xlsx|csv|tsv)$/i.test(p);
const isDrawing = (p: string) => /\.excalidraw\.svg$/i.test(p);

/** Card for a linked file. Spreadsheets show a live grid preview; double-click or Open launches the editor. */
export const FileCardView = FileCard.extend({
  addNodeView() {
    return ({ node }) => {
      const path: string = node.attrs.path;
      const name: string = node.attrs.name || path;
      const [, icon, openLabel] = ICON.find(([re]) => re.test(path)) ?? [null, 'file', 'Open file'];
      const dom = el('div', 'file-card');
      dom.dataset.path = path;
      dom.style.position = 'relative';
      const head = el('div', 'file-card-head');
      head.innerHTML = ic(icon);
      if (isDrawing(path)) head.append(el('strong', '', 'Drawing'), el('span', 'ui-hint', '/'), el('span', 'ui-hint mono', name));
      else if (isSheet(path)) head.append(el('strong', '', 'Spreadsheet'), el('span', 'ui-hint', '/'), el('span', 'ui-hint mono', name)); else head.append(el('strong', '', name), el('span', 'ui-hint', path));
      const body = el('div', 'file-card-body');
      const tb = el('div', 'ui-embed-toolbar');
      let data: SheetData | null = null;
      const btn = (i: string, title: string, run: () => void) => { const b = el('button', 'ui-icon-button sm'); b.title = title; b.setAttribute('aria-label', title); b.innerHTML = ic(i); b.onmousedown = (e) => e.preventDefault(); b.onclick = run; return b; };
      const open = () => post({ type: WebviewToHost.OPEN_LINK, target: path });
      tb.appendChild(btn('link-external', openLabel, open));
      if (isSheet(path)) {
        tb.appendChild(btn('export', 'Export as CSV', () => { if (data?.ok) void navigator.clipboard.writeText(serializeTable(data.rows, ',')).then(() => notify({ tone: 'success', message: 'Spreadsheet copied as CSV' })); }));
        tb.appendChild(btn('refresh', 'Refresh', () => void load()));
      }
      const draw = () => {
        body.innerHTML = '';
        if (!data) { body.innerHTML = '<span class="ui-spinner"></span> Loading…'; return; }
        if (!data.ok) {
          const err = el('div', 'ui-inline-error'); err.innerHTML = ic(data.missing ? 'warning' : 'error');
          err.appendChild(el('span', '', data.missing ? `Linked file not found: ${path}` : data.error));
          const retry = el('button', 'ui-button ghost', data.missing ? 'Try again' : 'Retry'); retry.onclick = () => void load();
          err.appendChild(retry);
          body.appendChild(err);
          return;
        }
        const host = el('div', 'xl-embed');
        body.appendChild(host);
        // Edits save straight back to the file (debounced); xlsx keeps its other sheets, csv/tsv have just the one.
        let timer: ReturnType<typeof setTimeout> | undefined;
        mountSheet(host, {
          sheets: data.sheets ?? [{ name: data.sheet, rows: data.rows }], editable: !!data.sheets, minCols: 20, minRows: 18,
          onChange: (sheets) => { clearTimeout(timer); timer = setTimeout(() => post({ type: WebviewToHost.SHEET_WRITE, path, sheets }), 500); },
        });
      };
      const load = async () => { if (!isSheet(path)) return; data = null; draw(); data = await requestSheet(path); draw(); };
      if (isDrawing(path)) {
        // The drawing is an SVG that still renders anywhere; show it as the preview and open Excalidraw on double-click.
        const img = el('img', 'drawing-preview') as HTMLImageElement; img.alt = name;
        const src = () => `${S.baseUri}/${encodeURI(path.replace(/^\.\//, ''))}?v=${Date.now()}`;
        img.src = src();
        img.onerror = () => { body.replaceChildren(el('div', 'ui-inline-error', `Drawing not found: ${path}`)); };
        body.appendChild(img);
        tb.appendChild(btn('refresh', 'Refresh preview', () => { img.src = src(); }));
      }
      dom.append(head, body, tb);
      dom.ondblclick = (e) => { if (!(isSheet(path) && data?.ok && body.contains(e.target as Node))) open(); }; // a double-click inside a live grid edits the cell
      if (isSheet(path)) void load(); else if (!isDrawing(path)) body.remove();
      return { dom, ignoreMutation: () => true, stopEvent: (e) => tb.contains(e.target as Node) || body.contains(e.target as Node) || (e.type === 'dblclick'), update: (n) => n.type === node.type && n.attrs.path === path };
    };
  },
});
