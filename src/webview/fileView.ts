import JSZip from 'jszip';
import mammoth from 'mammoth/mammoth.browser';
import { FileKind, MIME, extOf, formatSize, hexRows } from '../core/files/kind';
import type { FileAction } from './pdfView';

export interface FileInfo { kind: FileKind; name: string; size: number; modified: number; tooBig?: boolean }

const cod = (n: string) => `<span class="codicon codicon-${n}" aria-hidden="true"></span>`;
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const ICON: Record<FileKind, string> = { pdf: 'file-pdf', image: 'file-media', audio: 'unmute', video: 'device-camera-video', docx: 'file', zip: 'file-zip', text: 'file-code', binary: 'file-binary' };
const LABEL: Record<FileKind, string> = { pdf: 'PDF document', image: 'Image', audio: 'Audio', video: 'Video', docx: 'Word document', zip: 'Archive', text: 'Text file', binary: 'Binary file' };

export const decode = (b64: string): Uint8Array => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

function button(icon: string, title: string, run: () => void, label = ''): HTMLButtonElement {
  const b = h('button', 'pv-btn'); b.innerHTML = cod(icon) + (label ? `<span>${label}</span>` : ''); b.title = title; b.setAttribute('aria-label', title); b.onclick = run; return b;
}

/** Opens any file in a native-style viewer: header with file facts and the actions every file app offers. */
export async function mountFile(root: HTMLElement, info: FileInfo, base64: string, act: (a: FileAction) => void): Promise<void> {
  root.innerHTML = '';
  const app = h('div', 'pv fv'); root.append(app);
  const bar = h('div', 'pv-toolbar');
  const title = h('div', 'fv-title'); title.innerHTML = cod(ICON[info.kind]);
  title.append(h('strong', '', info.name), h('span', 'fv-meta', `${LABEL[info.kind]} · ${formatSize(info.size)} · ${new Date(info.modified).toLocaleDateString()}`));
  const tools = h('div', 'fv-tools');
  bar.append(title, h('span', 'pv-sep'), tools, h('span', 'pv-grow'),
    ...(info.kind === 'text' || info.kind === 'binary' ? [] : [button('go-to-file', 'Open as text', () => act('openText'))]),
    button('save', 'Save a copy', () => act('saveCopy')), button('folder-opened', 'Reveal in file explorer', () => act('reveal')), button('link-external', 'Open in default app', () => act('openExternal')));
  const body = h('div', 'fv-body'); app.append(bar, body);
  if (info.tooBig || !base64 && info.size > 0) { body.append(notice('This file is too large to preview here.', 'Use “Open in default app” to view it.')); return; }
  const bytes = decode(base64);
  try {
    if (info.kind === 'image') image(body, tools, info, bytes);
    else if (info.kind === 'audio' || info.kind === 'video') media(body, info, bytes);
    else if (info.kind === 'docx') await docx(body, tools, bytes);
    else if (info.kind === 'zip') await zip(body, tools, bytes);
    else if (info.kind === 'text') text(body, tools, bytes);
    else hex(body, tools, bytes);
  } catch (e) { body.append(notice('This file could not be previewed.', (e as Error).message)); }
}

function notice(a: string, b = ''): HTMLElement { const d = h('div', 'fv-error'); d.append(h('strong', '', a)); if (b) d.append(h('div', '', b)); return d; }
const urlOf = (bytes: Uint8Array, name: string) => URL.createObjectURL(new Blob([bytes as BlobPart], { type: MIME[extOf(name)] ?? 'application/octet-stream' }));

function image(body: HTMLElement, tools: HTMLElement, info: FileInfo, bytes: Uint8Array): void {
  const stage = h('div', 'fv-stage checker'); const img = h('img', 'fv-img'); img.alt = info.name; img.src = urlOf(bytes, info.name); stage.append(img); body.append(stage);
  let z: number | 'fit' = 'fit', rot = 0;
  const dims = h('span', 'fv-meta');
  const apply = () => {
    const fit = z === 'fit';
    img.style.maxWidth = fit ? '100%' : 'none'; img.style.maxHeight = fit ? '100%' : 'none';
    img.style.width = fit ? '' : `${Math.round(img.naturalWidth * (z as number))}px`;
    img.style.transform = rot ? `rotate(${rot}deg)` : '';
    dims.textContent = img.naturalWidth ? `${img.naturalWidth} × ${img.naturalHeight}px · ${fit ? 'Fit' : `${Math.round((z as number) * 100)}%`}` : '';
  };
  const cur = () => (z === 'fit' ? Math.min(1, (stage.clientWidth - 32) / (img.naturalWidth || 1)) : z);
  img.onload = apply;
  tools.append(
    button('zoom-out', 'Zoom out', () => { z = Math.max(0.1, +(cur() * 0.8).toFixed(3)); apply(); }), button('zoom-in', 'Zoom in', () => { z = Math.min(8, +(cur() * 1.25).toFixed(3)); apply(); }),
    button('screen-normal', 'Fit to window', () => { z = 'fit'; apply(); }), button('screen-full', 'Actual size (100%)', () => { z = 1; apply(); }),
    button('redo', 'Rotate clockwise', () => { rot = (rot + 90) % 360; apply(); }),
    button('symbol-color', 'Change background', () => { const order = ['checker', 'light', 'dark']; const c = order.findIndex((o) => stage.classList.contains(o)); stage.classList.remove(order[c]); stage.classList.add(order[(c + 1) % 3]); }),
    dims);
}

function media(body: HTMLElement, info: FileInfo, bytes: Uint8Array): void {
  const wrap = h('div', 'fv-media');
  const el = h(info.kind === 'audio' ? 'audio' : 'video'); el.controls = true; el.src = urlOf(bytes, info.name);
  if (info.kind === 'video') el.style.maxWidth = '100%';
  wrap.append(el); body.append(wrap);
}

async function docx(body: HTMLElement, tools: HTMLElement, bytes: Uint8Array): Promise<void> {
  const res = await mammoth.convertToHtml({ arrayBuffer: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer });
  const doc = new DOMParser().parseFromString(res.value, 'text/html');
  doc.querySelectorAll('script,iframe,object,embed,link,style').forEach((e) => e.remove());
  doc.querySelectorAll('*').forEach((e) => { for (const a of [...e.attributes]) if (/^on/i.test(a.name) || (a.name === 'href' && /^\s*javascript:/i.test(a.value))) e.removeAttribute(a.name); });
  const stage = h('div', 'fv-stage doc'); const page = h('article', 'fv-paper'); page.innerHTML = doc.body.innerHTML; stage.append(page); body.append(stage);
  let size = 100;
  const set = (d: number) => { size = Math.max(50, Math.min(250, size + d)); page.style.fontSize = `${size}%`; label.textContent = `${size}%`; };
  const label = h('span', 'fv-meta', '100%');
  tools.append(button('zoom-out', 'Zoom out', () => set(-10)), button('zoom-in', 'Zoom in', () => set(10)), label);
  if (res.messages.length) tools.append(h('span', 'fv-meta', `${res.messages.length} formatting note${res.messages.length === 1 ? '' : 's'}`));
}

async function zip(body: HTMLElement, tools: HTMLElement, bytes: Uint8Array): Promise<void> {
  const z = await JSZip.loadAsync(bytes);
  const entries = Object.values(z.files).map((f) => ({ name: f.name, dir: f.dir, size: (f as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize ?? 0, date: f.date }));
  const filter = h('input', 'pv-find-input'); filter.placeholder = 'Filter files'; filter.setAttribute('aria-label', 'Filter files');
  const count = h('span', 'fv-meta');
  tools.append(filter, count);
  const wrap = h('div', 'fv-stage'); const table = h('table', 'fv-table'); wrap.append(table); body.append(wrap);
  const draw = () => {
    const q = filter.value.toLowerCase(); table.replaceChildren();
    const head = table.createTHead().insertRow(); ['Name', 'Size', 'Modified'].forEach((t) => head.append(Object.assign(document.createElement('th'), { textContent: t })));
    const tb = table.createTBody(); let n = 0;
    for (const e of entries) {
      if (q && !e.name.toLowerCase().includes(q)) continue;
      n++; const r = tb.insertRow();
      const depth = e.name.replace(/\/$/, '').split('/').length - 1;
      const c = r.insertCell(); c.innerHTML = cod(e.dir ? 'folder' : 'file'); c.style.paddingLeft = `${12 + depth * 16}px`; c.append(' ' + e.name.replace(/\/$/, '').split('/').pop());
      r.insertCell().textContent = e.dir ? '' : formatSize(e.size); r.insertCell().textContent = e.date ? e.date.toLocaleDateString() : '';
    }
    count.textContent = `${n} item${n === 1 ? '' : 's'}`;
  };
  filter.oninput = draw; draw();
}

const MAX_LINES = 20000;
function text(body: HTMLElement, tools: HTMLElement, bytes: Uint8Array): void {
  const all = new TextDecoder().decode(bytes).replace(/\r\n?/g, '\n').split('\n');
  const lines = all.slice(0, MAX_LINES);
  const view = h('div', 'fv-code'); const pre = h('div', 'fv-lines'); view.append(pre); body.append(view);
  let q = '';
  const draw = () => {
    pre.replaceChildren();
    lines.forEach((l, i) => {
      const row = h('div', 'fv-line'); row.append(h('span', 'fv-ln', String(i + 1)));
      const t = h('span', 'fv-lt');
      if (q && l.toLowerCase().includes(q)) { let pos = 0; for (let k = l.toLowerCase().indexOf(q); k >= 0; k = l.toLowerCase().indexOf(q, pos)) { t.append(l.slice(pos, k), Object.assign(h('mark', 'pv-hit'), { textContent: l.slice(k, k + q.length) })); pos = k + q.length; } t.append(l.slice(pos)); } else t.textContent = l || ' ';
      row.append(t); pre.append(row);
    });
    if (all.length > MAX_LINES) pre.append(h('div', 'fv-more', `Showing the first ${MAX_LINES.toLocaleString()} of ${all.length.toLocaleString()} lines. Use “Open as text” in the editor for the rest.`));
  };
  const find = h('input', 'pv-find-input'); find.placeholder = 'Find'; find.setAttribute('aria-label', 'Find');
  const hitsLabel = h('span', 'fv-meta');
  let idx = -1;
  const jump = (d: number) => { const m = [...pre.querySelectorAll('mark.pv-hit')]; if (!m.length) return; idx = (idx + d + m.length) % m.length; m.forEach((x) => x.classList.remove('on')); m[idx].classList.add('on'); m[idx].scrollIntoView({ block: 'center' }); hitsLabel.textContent = `${idx + 1} of ${m.length}`; };
  find.oninput = () => { q = find.value.toLowerCase(); idx = -1; draw(); const n = pre.querySelectorAll('mark.pv-hit').length; hitsLabel.textContent = q ? (n ? `${n} matches` : 'No matches') : ''; if (n) jump(1); };
  find.onkeydown = (e) => { if (e.key === 'Enter') jump(e.shiftKey ? -1 : 1); };
  const wrapBtn = button('word-wrap', 'Wrap long lines', () => { const on = view.classList.toggle('wrap'); wrapBtn.setAttribute('aria-pressed', String(on)); });
  tools.append(find, hitsLabel, button('arrow-up', 'Previous match', () => jump(-1)), button('arrow-down', 'Next match', () => jump(1)), wrapBtn);
  document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') { e.preventDefault(); find.focus(); find.select(); } });
  draw();
}

const PAGE = 4096;
function hex(body: HTMLElement, tools: HTMLElement, bytes: Uint8Array): void {
  const view = h('div', 'fv-code hex'); body.append(view);
  let start = 0;
  const label = h('span', 'fv-meta');
  const draw = () => {
    view.replaceChildren();
    const head = h('div', 'fv-line fv-hex-head'); head.append(h('span', 'fv-ln', 'Offset'), h('span', 'fv-hx', '00 01 02 03 04 05 06 07 08 09 0a 0b 0c 0d 0e 0f'), h('span', 'fv-as', 'Text')); view.append(head);
    for (const r of hexRows(bytes, start, PAGE)) { const row = h('div', 'fv-line'); row.append(h('span', 'fv-ln', r.offset), h('span', 'fv-hx', r.hex), h('span', 'fv-as', r.ascii)); view.append(row); }
    label.textContent = `${start.toLocaleString()}–${Math.min(bytes.length, start + PAGE).toLocaleString()} of ${bytes.length.toLocaleString()} bytes`;
  };
  tools.append(button('chevron-left', 'Previous page of bytes', () => { start = Math.max(0, start - PAGE); draw(); }), button('chevron-right', 'Next page of bytes', () => { if (start + PAGE < bytes.length) start += PAGE; draw(); }), label);
  draw();
}
