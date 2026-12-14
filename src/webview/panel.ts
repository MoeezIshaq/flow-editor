import { parseTable, serializeTable, Sheet } from '../core/editors/sheet';
import { htmlOutline } from '../core/editors/htmlOutline';
import type { PanelToHost, PanelToWebview } from '../shared/panelMessages';
import BpmnModeler from 'bpmn-js/lib/Modeler';
import { mountExcalidraw } from './excalidrawView';
import ForceGraph3D from '3d-force-graph';
import { mountPdf } from './pdfView';
import { openDocument } from '../core/document';
import { renderHtml } from '../core/export/htmlRenderer';
import { vegaLiteToSvg } from '../core/editors/vega';
import { ofkToMermaid } from '../core/editors/ofk';
import mermaid from 'mermaid';
import '@vscode/codicons/dist/codicon.css';
import 'bpmn-js/dist/assets/diagram-js.css';
import 'bpmn-js/dist/assets/bpmn-js.css';
import 'bpmn-js/dist/assets/bpmn-font/css/bpmn.css';

declare function acquireVsCodeApi(): { postMessage(m: PanelToHost): void };
const vscode = acquireVsCodeApi();
const root = document.getElementById('root')!;
const change = (text: string) => vscode.postMessage({ type: 'PANEL_CHANGE', text });

function renderGrid(host: HTMLElement, rows: Sheet, onChange: () => void): void {
  const width = Math.max(1, ...rows.map((r) => r.length));
  host.innerHTML = '';
  const table = document.createElement('table');
  table.className = 'grid';
  rows.forEach((r, ri) => {
    const tr = table.insertRow();
    for (let ci = 0; ci < width; ci++) {
      const td = tr.insertCell();
      td.contentEditable = 'true';
      td.textContent = r[ci] ?? '';
      td.oninput = () => {
        while (rows[ri].length <= ci) rows[ri].push('');
        rows[ri][ci] = td.textContent ?? '';
        onChange();
      };
    }
  });
  host.append(table);
}

function xlsxView(text: string): void {
  const sheets: { name: string; rows: Sheet }[] = JSON.parse(text);
  root.innerHTML = '';
  const tabs = document.createElement('div');
  tabs.className = 'tabs';
  const body = document.createElement('div');
  root.append(tabs, body);
  const show = (i: number) => {
    [...tabs.children].forEach((t, k) => t.classList.toggle('on', k === i));
    renderGrid(body, sheets[i].rows, () => change(JSON.stringify(sheets)));
  };
  sheets.forEach((s, i) => {
    const b = document.createElement('button');
    b.textContent = s.name;
    b.onclick = () => show(i);
    tabs.append(b);
  });
  show(0);
}

function sheet(fileName: string, text: string): void {
  const sep = fileName.toLowerCase().endsWith('.tsv') ? '\t' : ',';
  const rows: Sheet = parseTable(text, sep);
  const width = Math.max(1, ...rows.map((r) => r.length));
  root.innerHTML = '';
  const table = document.createElement('table');
  table.className = 'grid';
  rows.forEach((r, ri) => {
    const tr = table.insertRow();
    for (let ci = 0; ci < width; ci++) {
      const td = tr.insertCell();
      td.contentEditable = 'true';
      td.textContent = r[ci] ?? '';
      td.oninput = () => {
        rows[ri][ci] = td.textContent ?? '';
        while (rows[ri].length <= ci) rows[ri].push('');
        change(serializeTable(rows, sep));
      };
    }
  });
  root.append(table);
}

function outlineView(text: string): void {
  root.innerHTML = '<h3>HTML outline</h3>';
  for (const h of htmlOutline(text)) {
    const d = document.createElement('div');
    d.textContent = h.text + (h.id ? `  #${h.id}` : '');
    d.style.paddingLeft = `${(h.level - 1) * 16}px`;
    root.append(d);
  }
  if (!root.children[1]) root.append(Object.assign(document.createElement('div'), { textContent: 'No headings found.' }));
}

function diagram(m: Extract<PanelToWebview, { type: 'PANEL_LOAD' }>): void {
  root.innerHTML = '';
  if (!m.rendered) return;
  if (m.rendered.ok) {
    // SVG produced by our own CLI call on the user's file; shown as an <img> so scripts can never run.
    const img = document.createElement('img');
    img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(m.rendered.output)))}`;
    img.className = 'diagram';
    root.append(img);
  } else {
    const e = document.createElement('pre');
    e.className = 'error';
    e.textContent = m.rendered.error;
    root.append(e);
  }
}

function graph(text: string): void {
  root.innerHTML = '';
  root.style.padding = '0';
  let data: { nodes: { id: string; name: string }[]; links: { source: string; target: string }[] };
  try { data = JSON.parse(text); } catch { root.textContent = 'The graph data could not be read.'; return; }
  const g = new (ForceGraph3D as any)(root)
    .graphData(data)
    .nodeLabel('name')
    .backgroundColor('#00000000')
    .nodeColor(() => '#8b5cf6')
    .linkOpacity(0.4)
    .onNodeClick((n: { id: string }) => vscode.postMessage({ type: 'PANEL_OPEN', path: n.id }));
  g.width(window.innerWidth).height(window.innerHeight);
  window.addEventListener('resize', () => g.width(window.innerWidth).height(window.innerHeight));
}

function presentation(slides: string[], o: { fontSize: number; widthPct: number }): void {
  root.innerHTML = '';
  document.body.classList.add('presenting');
  const stage = document.createElement('div');
  stage.className = 'stage';
  const controls = document.createElement('div');
  controls.className = 'present-controls';
  root.append(stage, controls);
  const rendered = slides.map((md) => renderHtml(openDocument(md).editor.getJSON() as any));
  let i = 0, font = o.fontSize, width = o.widthPct;
  const apply = () => { stage.style.fontSize = `${2 * font}rem`; stage.style.width = `${width}%`; stage.innerHTML = rendered[i] ?? ''; label.textContent = `${i + 1} / ${rendered.length}`; };
  const go = (d: number) => { i = Math.max(0, Math.min(rendered.length - 1, i + d)); apply(); };
  const mk = (title: string, icon: string, run: () => void) => { const b = document.createElement('button'); b.className = 'pc-btn'; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = `<span class="codicon codicon-${icon}"></span>`; b.onclick = run; controls.appendChild(b); return b; };
  const label = document.createElement('span');
  label.className = 'pc-label';
  mk('Previous slide', 'chevron-left', () => go(-1)); controls.appendChild(label); mk('Next slide', 'chevron-right', () => go(1));
  controls.appendChild(Object.assign(document.createElement('span'), { className: 'pc-sep' }));
  mk('Smaller text', 'remove', () => { font = Math.max(0.5, font - 0.1); apply(); }); mk('Larger text', 'add', () => { font = Math.min(3, font + 0.1); apply(); });
  mk('Narrower page', 'arrow-both', () => { width = Math.max(40, width - 10); apply(); });
  document.onkeydown = (e) => { if (['ArrowRight', 'PageDown', ' ', 'Enter'].includes(e.key)) go(1); else if (['ArrowLeft', 'PageUp', 'Backspace'].includes(e.key)) go(-1); else if (e.key === 'Home') go(-i); else if (e.key === 'End') go(rendered.length); };
  apply();
}

async function vega(text: string): Promise<void> {
  const r = await vegaLiteToSvg(text);
  root.innerHTML = '';
  if (r.ok) {
    const img = document.createElement('img');
    img.className = 'diagram';
    img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(r.svg)))}`;
    root.append(img);
  } else {
    const e = document.createElement('pre');
    e.className = 'error';
    e.textContent = r.error;
    root.append(e);
  }
}

mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'default' });
let ofkSeq = 0;
let ofkTimer: ReturnType<typeof setTimeout> | undefined;

/** OpenFlow canvas (.ofk): the text DSL on the left, the rendered diagram on the right; edits save back to the file. */
function ofkEditor(text: string): void {
  if (document.getElementById('ofk-src')) { const ta = document.getElementById('ofk-src') as HTMLTextAreaElement; if (ta.value !== text) { ta.value = text; void drawOfk(ta.value); } return; }
  root.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'ofk-split';
  const ta = document.createElement('textarea');
  ta.id = 'ofk-src';
  ta.value = text;
  ta.setAttribute('aria-label', 'OpenFlow source');
  const out = document.createElement('div');
  out.id = 'ofk-out';
  wrap.append(ta, out);
  root.appendChild(wrap);
  ta.oninput = () => { change(ta.value); clearTimeout(ofkTimer); ofkTimer = setTimeout(() => void drawOfk(ta.value), 250); };
  void drawOfk(text);
}
async function drawOfk(src: string): Promise<void> {
  const out = document.getElementById('ofk-out')!;
  try {
    out.classList.remove('error');
    out.innerHTML = (await mermaid.render(`ofk${++ofkSeq}`, ofkToMermaid(src))).svg;
  } catch (e) {
    out.classList.add('error');
    out.textContent = `Could not draw this diagram: ${(e as Error).message.split('\n')[0]}`;
  }
}

let drawn = false;
let modeler: BpmnModeler | null = null;
let lastXml = '';
let bpmnToken = 0;
async function bpmn(text: string): Promise<void> {
  if (text === lastXml && modeler) return;
  const token = ++bpmnToken;
  root.innerHTML = '<div id="bpmn" style="height:100vh"></div>';
  modeler?.destroy();
  modeler = new BpmnModeler({ container: '#bpmn' });
  const mine = modeler;
  try {
    await mine.importXML(text || EMPTY_BPMN);
    if (token !== bpmnToken) return; // superseded while importing
  } catch (e) {
    if (token !== bpmnToken) return;
    const pre = document.createElement('pre');
    pre.className = 'error';
    pre.textContent = `Invalid BPMN: ${(e as Error).message}`;
    root.innerHTML = '';
    root.append(pre);
    return;
  }
  lastXml = text;
  modeler.on('commandStack.changed', async () => {
    const { xml } = await modeler!.saveXML({ format: true });
    lastXml = xml ?? '';
    change(lastXml);
  });
}
const EMPTY_BPMN = `<?xml version="1.0" encoding="UTF-8"?><bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" id="d" targetNamespace="http://bpmn.io/schema/bpmn"><bpmn:process id="p" isExecutable="false"/><bpmndi:BPMNDiagram id="bd"><bpmndi:BPMNPlane id="bp" bpmnElement="p"/></bpmndi:BPMNDiagram></bpmn:definitions>`;

window.addEventListener('message', (ev: MessageEvent<PanelToWebview>) => {
  const m = ev.data;
  if (m.type !== 'PANEL_LOAD') return;
  if (m.kind === 'sheet') sheet(m.fileName, m.text);
  else if (m.kind === 'htmlOutline') outlineView(m.text);
  else if (m.kind === 'diagram') diagram(m);
  else if (m.kind === 'graph') graph(m.text);
  else if (m.kind === 'vega') void vega(m.text);
  else if (m.kind === 'xlsx') xlsxView(m.text);
  else if (m.kind === 'ofk') ofkEditor(m.text);
  else if (m.kind === 'pdf') void mountPdf(root, m.data ?? '', m.workerUri ?? '', m.preRenderPages ?? 3);
  else if (m.kind === 'presentation') presentation(m.slides ?? [], m.present ?? { fontSize: 1, widthPct: 100 });
  else if (m.kind === 'excalidraw') { if (!drawn) { drawn = true; root.innerHTML = ''; mountExcalidraw(root, m.fileName, m.text, change); } }
  else void bpmn(m.text);
});
vscode.postMessage({ type: 'PANEL_READY' });
