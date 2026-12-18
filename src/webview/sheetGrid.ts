/** Excel-style grid (toolbar, name box, formula bar, lettered columns, numbered rows, sheet tabs). Shared by the spreadsheet editor and the note's embedded card. */
import { CellFmt, SheetFmt, formatValue } from '../core/editors/xlsx';

export interface GridSheet { name: string; rows: string[][]; fmt?: SheetFmt }
export interface GridOpts { sheets: GridSheet[]; editable: boolean; minCols: number; minRows: number; onChange?: (sheets: GridSheet[]) => void }

export const colLabel = (n: number): string => { let s = ''; for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const node = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/** Drops trailing empty cells and rows so a saved sheet does not grow with the visible grid. */
export function trimRows(rows: string[][]): string[][] {
  const out = rows.map((r) => { const c = [...r]; while (c.length && c[c.length - 1] === '') c.pop(); return c; });
  while (out.length && !out[out.length - 1].length) out.pop();
  return out;
}

/** Adds or removes one decimal place in an Excel number format (`0.00` -> `0.000`). Percent and currency keep their symbol. */
export function stepDecimals(nf: string | undefined, by: 1 | -1): string {
  const base = nf ?? '0';
  const [int, dec = ''] = base.replace(/%$/, '').split('.');
  const pct = base.endsWith('%') ? '%' : '';
  const n = Math.max(0, dec.length + by);
  return `${int}${n ? '.' + '0'.repeat(n) : ''}${pct}`;
}

const SVG: Record<string, string> = {
  undo: '<path d="M5 4 2 7l3 3M2 7h7a4 4 0 0 1 0 8H6"/>', redo: '<path d="m11 4 3 3-3 3M14 7H7a4 4 0 0 0 0 8h3"/>',
  paint: '<rect x="2.5" y="2" width="9" height="4" rx="1"/><path d="M11.5 4H14v4H8v2"/><rect x="7" y="10" width="2" height="4"/>',
  clear: '<path d="M2 3h8M6 3v9M9.5 9.5l4 4M13.5 9.5l-4 4"/>',
  decrease: '<path d="M5 2.5a2 2 0 0 0-2 2v2a2 2 0 0 0 4 0v-2a2 2 0 0 0-2-2zM13 9H8M10 7l-2 2 2 2"/><path d="M9.5 13.5h.01M13 13.5h.01" stroke-width="2"/>',
  increase: '<path d="M5 2.5a2 2 0 0 0-2 2v2a2 2 0 0 0 4 0v-2a2 2 0 0 0-2-2zM9.5 5.5h.01" /><path d="M8 11h5M11 9l2 2-2 2"/><path d="M4 13h.01" stroke-width="2"/>',
  fill: '<path d="M3 9 8 4l4.5 4.5-5 5zM2 15h12" /><path d="M13 10.5c.8 1 1.2 1.7 1.2 2.2a1.2 1.2 0 0 1-2.4 0c0-.5.4-1.2 1.2-2.2z"/>',
  borders: '<rect x="2.5" y="2.5" width="11" height="11"/><path d="M8 2.5v11M2.5 8h11"/>',
  left: '<path d="M2 3h12M2 6h8M2 9h12M2 12h8"/>', center: '<path d="M2 3h12M4 6h8M2 9h12M4 12h8"/>', right: '<path d="M2 3h12M6 6h8M2 9h12M6 12h8"/>',
  top: '<path d="M2 2h12M8 14V5M5 8l3-3 3 3"/>', middle: '<path d="M2 8h12M8 2v4M5 4l3 3 3-3M8 14v-4M5 12l3-3 3 3"/>', bottom: '<path d="M2 14h12M8 2v9M5 8l3 3 3-3"/>',
  wrap: '<path d="M2 4h12M2 8h9a2.5 2.5 0 0 1 0 5H8M2 12h3M9.5 11l-1.5 2 1.5 2"/>',
};
const icon = (n: string) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SVG[n]}</svg>`;

export function mountSheet(host: HTMLElement, o: GridOpts): void {
  host.innerHTML = '';
  let sheets: GridSheet[] = o.sheets.map((s) => ({ name: s.name, rows: s.rows.map((r) => [...r]), fmt: { ...(s.fmt ?? {}) } }));
  let cur = 0, ar = 0, ac = 0, er = 0, ec = 0, editing: HTMLElement | null = null;
  const undoStack: string[] = [], redoStack: string[] = [];
  const root = node('div', `xl${o.editable ? ' editable' : ''}`);
  const toolbar = node('div', 'xl-toolbar');
  const bar = node('div', 'xl-formula');
  const nameBox = node('span', 'xl-name');
  const formula = node('input', 'xl-input');
  formula.readOnly = !o.editable; formula.setAttribute('aria-label', 'Formula bar');
  bar.append(nameBox, node('span', 'xl-fx', 'fx'), formula);
  const scroll = node('div', 'xl-scroll');
  const tabs = node('div', 'xl-tabs');
  if (o.editable) root.appendChild(toolbar);
  root.append(bar, scroll, tabs);
  host.append(root);

  const rowsOf = () => sheets[cur].rows;
  const fmtOf = () => (sheets[cur].fmt ??= {});
  const emit = () => o.onChange?.(sheets.map((s) => ({ name: s.name, rows: trimRows(s.rows), ...(Object.keys(s.fmt ?? {}).length ? { fmt: s.fmt } : {}) })));
  const cell = (r: number, c: number) => scroll.querySelector<HTMLElement>(`td[data-r="${r}"][data-c="${c}"]`);
  const value = (r: number, c: number) => rowsOf()[r]?.[c] ?? '';
  const snapshot = () => { undoStack.push(JSON.stringify(sheets)); if (undoStack.length > 100) undoStack.shift(); redoStack.length = 0; syncTools(); };
  const setValue = (r: number, c: number, v: string) => {
    const rows = rowsOf();
    if (value(r, c) === v) return;
    snapshot();
    while (rows.length <= r) rows.push([]);
    while (rows[r].length <= c) rows[r].push('');
    rows[r][c] = v;
    emit();
  };

  /** Writes a cell's text and look. The formula bar and the editor use the raw value; the grid shows it through its number format. */
  function paint(td: HTMLElement, r: number, c: number): void {
    const f: CellFmt = fmtOf()[`${r},${c}`] ?? {};
    td.textContent = formatValue(value(r, c), f.nf);
    const st = td.style;
    st.fontWeight = f.b ? '700' : ''; st.fontStyle = f.i ? 'italic' : '';
    st.textDecoration = [f.u ? 'underline' : '', f.s ? 'line-through' : ''].filter(Boolean).join(' ');
    st.color = f.color ?? (f.fill ? '#1f1f1f' : ''); st.backgroundColor = f.fill ?? ''; // like Excel: dark text on a custom fill, so it stays readable in dark mode
    st.textAlign = f.h ?? (f.nf || /^-?\d+(\.\d+)?$/.test(value(r, c)) ? 'right' : '');
    st.verticalAlign = f.v ?? ''; st.fontSize = f.size ? `${f.size}px` : '';
    st.whiteSpace = f.wrap ? 'normal' : '';
    st.boxShadow = f.bd ? 'inset 0 0 0 1px #000' : '';
  }

  const bounds = () => ({ r0: Math.min(ar, er), r1: Math.max(ar, er), c0: Math.min(ac, ec), c1: Math.max(ac, ec) });
  function mark(): void {
    scroll.querySelectorAll('.sel, .rng, .xl-hl').forEach((e) => e.classList.remove('sel', 'rng', 'xl-hl'));
    const { r0, r1, c0, c1 } = bounds();
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cell(r, c)?.classList.add('rng');
    cell(ar, ac)?.classList.replace('rng', 'sel');
    for (let c = c0; c <= c1; c++) scroll.querySelector(`th[data-col="${c}"]`)?.classList.add('xl-hl');
    for (let r = r0; r <= r1; r++) scroll.querySelector(`th[data-row="${r}"]`)?.classList.add('xl-hl');
  }
  function select(r: number, c: number, extend = false): void {
    r = Math.max(0, r); c = Math.max(0, c);
    if (extend) { er = r; ec = c; } else { ar = er = r; ac = ec = c; }
    const td = cell(extend ? ar : ar, extend ? ac : ac);
    if (!td) return;
    mark();
    nameBox.textContent = extend && (er !== ar || ec !== ac) ? `${colLabel(Math.min(ac, ec))}${Math.min(ar, er) + 1}:${colLabel(Math.max(ac, ec))}${Math.max(ar, er) + 1}` : `${colLabel(ac)}${ar + 1}`;
    formula.value = value(ar, ac);
    td.focus({ preventScroll: true });
    cell(extend ? er : ar, extend ? ec : ac)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    syncTools();
  }

  function beginEdit(td: HTMLElement, replace?: string): void {
    if (!o.editable || editing) return;
    editing = td;
    td.contentEditable = 'true';
    td.classList.add('editing');
    td.textContent = replace !== undefined ? replace : value(ar, ac);
    td.focus();
    const sel = window.getSelection?.();
    if (sel && td.firstChild) { sel.selectAllChildren(td); sel.collapseToEnd(); }
  }
  function endEdit(commit: boolean): void {
    const td = editing;
    if (!td) return;
    editing = null;
    const r = Number(td.dataset.r), c = Number(td.dataset.c);
    if (commit) setValue(r, c, td.textContent ?? '');
    td.contentEditable = 'false';
    td.classList.remove('editing');
    paint(td, r, c);
    formula.value = value(r, c);
    td.focus({ preventScroll: true });
  }

  function draw(): void {
    const rows = rowsOf();
    const nc = Math.max(o.minCols, ...rows.map((r) => r.length));
    const nr = Math.max(o.minRows, rows.length);
    const table = node('table', 'xl-grid');
    const head = table.createTHead().insertRow();
    head.appendChild(node('th', 'xl-corner'));
    for (let c = 0; c < nc; c++) { const th = node('th', 'xl-col', colLabel(c)); th.dataset.col = String(c); head.appendChild(th); }
    const body = table.createTBody();
    for (let r = 0; r < nr; r++) {
      const tr = body.insertRow();
      const rh = node('th', 'xl-row', String(r + 1)); rh.dataset.row = String(r); tr.appendChild(rh);
      for (let c = 0; c < nc; c++) {
        const td = tr.insertCell();
        td.dataset.r = String(r); td.dataset.c = String(c);
        td.tabIndex = -1;
        paint(td, r, c);
      }
    }
    scroll.innerHTML = '';
    scroll.appendChild(table);
    select(ar, ac);
  }

  // ---------- toolbar ----------
  const tools: { el: HTMLElement; sync: () => void }[] = [];
  const syncTools = () => tools.forEach((t) => t.sync());
  const activeFmt = (): CellFmt => fmtOf()[`${ar},${ac}`] ?? {};
  function applyFmt(change: (f: CellFmt) => void): void {
    endEdit(true);
    snapshot();
    const { r0, r1, c0, c1 } = bounds();
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const key = `${r},${c}`;
      const f = { ...(fmtOf()[key] ?? {}) };
      change(f);
      for (const k of Object.keys(f) as (keyof CellFmt)[]) if (f[k] === undefined) delete f[k];
      if (Object.keys(f).length) fmtOf()[key] = f; else delete fmtOf()[key];
      const td = cell(r, c); if (td) paint(td, r, c);
    }
    emit(); syncTools();
    cell(ar, ac)?.focus({ preventScroll: true });
  }
  const button = (label: string, title: string, run: () => void, opts: { html?: string; cls?: string; pressed?: () => boolean; enabled?: () => boolean } = {}) => {
    const b = node('button', `xl-btn ${opts.cls ?? ''}`);
    if (opts.html) b.innerHTML = opts.html; else b.textContent = label;
    b.title = title; b.setAttribute('aria-label', title);
    b.onmousedown = (e) => e.preventDefault();
    b.onclick = run;
    tools.push({ el: b, sync: () => { if (opts.pressed) b.setAttribute('aria-pressed', String(opts.pressed())); if (opts.enabled) b.disabled = !opts.enabled(); } });
    return b;
  };
  const flag = (k: 'b' | 'i' | 'u' | 's' | 'wrap', label: string, title: string, cls: string) =>
    button(label, title, () => { const on = !activeFmt()[k]; applyFmt((f) => { if (on) f[k] = 1; else delete f[k]; }); }, { cls, pressed: () => !!activeFmt()[k] });
  const align = (k: 'h' | 'v', val: string, name: string) =>
    button('', `${name}`, () => { const on = activeFmt()[k] !== val; applyFmt((f) => { (f as Record<string, string | undefined>)[k] = on ? val : undefined; }); }, { html: icon(val), pressed: () => activeFmt()[k] === val });
  const colour = (title: string, key: 'color' | 'fill', glyph: string, svg?: string) => {
    const wrap = node('span', 'xl-colour');
    const b = button(glyph, title, () => input.click(), { cls: `xl-${key}`, html: svg ? icon(svg) : undefined });
    const input = node('input'); input.type = 'color'; input.value = key === 'color' ? '#000000' : '#ffff00'; input.setAttribute('aria-label', title); input.tabIndex = -1;
    input.oninput = () => { b.style.setProperty('--xl-swatch', input.value); applyFmt((f) => { f[key] = input.value; }); };
    wrap.append(b, input);
    return wrap;
  };
  const fontSize = node('span', 'xl-size', '11');
  const size = () => activeFmt().size ?? 11;
  const step = (by: number) => () => applyFmt((f) => { f.size = Math.max(6, Math.min(72, size() + by)); });
  tools.push({ el: fontSize, sync: () => { fontSize.textContent = String(size()); } });
  let painter: CellFmt | null = null;
  const sep = () => node('span', 'xl-sep');
  function undo(from: string[], to: string[]): void {
    const snap = from.pop(); if (snap === undefined) return;
    endEdit(false);
    to.push(JSON.stringify(sheets));
    sheets = JSON.parse(snap);
    cur = Math.min(cur, sheets.length - 1);
    drawTabs(); draw(); emit(); syncTools();
  }
  const numberFormat = node('select', 'xl-select');
  numberFormat.title = 'Number format'; numberFormat.setAttribute('aria-label', 'Number format');
  for (const [v, l] of [['', '123'], ['General', 'General'], ['0.00', 'Number'], ['$#,##0.00', 'Currency'], ['0.00%', 'Percent']]) numberFormat.add(new Option(l, v));
  numberFormat.onchange = () => { const v = numberFormat.value; if (v) applyFmt((f) => { f.nf = v === 'General' ? undefined : v; }); numberFormat.value = ''; };
  if (o.editable) {
    toolbar.append(
      button('', 'Undo', () => undo(undoStack, redoStack), { html: icon('undo'), enabled: () => undoStack.length > 0 }),
      button('', 'Redo', () => undo(redoStack, undoStack), { html: icon('redo'), enabled: () => redoStack.length > 0 }),
      sep(),
      button('', 'Paint format', () => { painter = { ...activeFmt() }; }, { html: icon('paint'), pressed: () => !!painter }),
      button('', 'Clear formatting', () => applyFmt((f) => { for (const k of Object.keys(f) as (keyof CellFmt)[]) delete f[k]; }), { html: icon('clear') }),
      sep(),
      button('$', 'Format as currency', () => applyFmt((f) => { f.nf = f.nf?.startsWith('$') ? undefined : '$#,##0.00'; }), { pressed: () => !!activeFmt().nf?.startsWith('$') }),
      button('%', 'Format as percent', () => applyFmt((f) => { f.nf = f.nf?.endsWith('%') ? undefined : '0.00%'; }), { pressed: () => !!activeFmt().nf?.endsWith('%') }),
      button('', 'Decrease decimal places', () => applyFmt((f) => { f.nf = stepDecimals(f.nf, -1); }), { html: icon('decrease') }),
      button('', 'Increase decimal places', () => applyFmt((f) => { f.nf = stepDecimals(f.nf, 1); }), { html: icon('increase') }),
      numberFormat,
      sep(),
      button('−', 'Decrease font size', step(-1)), fontSize, button('+', 'Increase font size', step(1)),
      sep(),
      flag('b', 'B', 'Bold', 'xl-b'), flag('i', 'I', 'Italic', 'xl-i'), flag('u', 'U', 'Underline', 'xl-u'), flag('s', 'S', 'Strikethrough', 'xl-s'),
      colour('Text colour', 'color', 'T'), colour('Fill colour', 'fill', '', 'fill'), button('', 'Borders', () => { const on = !activeFmt().bd; applyFmt((f) => { if (on) f.bd = 1; else delete f.bd; }); }, { html: icon('borders'), pressed: () => !!activeFmt().bd }),
      sep(),
      align('h', 'left', 'Align left'), align('h', 'center', 'Align centre'), align('h', 'right', 'Align right'),
      align('v', 'top', 'Align top'), align('v', 'middle', 'Align middle'), align('v', 'bottom', 'Align bottom'),
      button('', 'Wrap text', () => { const on = !activeFmt().wrap; applyFmt((f) => { if (on) f.wrap = 1; else delete f.wrap; }); }, { html: icon('wrap'), pressed: () => !!activeFmt().wrap }),
    );
  }

  // ---------- interaction ----------
  scroll.addEventListener('mousedown', (e) => {
    const td = (e.target as HTMLElement).closest('td') as HTMLElement | null;
    if (!td) return;
    if (editing && editing !== td) endEdit(true);
    if (editing === td) return;
    select(Number(td.dataset.r), Number(td.dataset.c), e.shiftKey);
    e.preventDefault();
    if (painter) { const p = painter; painter = null; applyFmt((f) => { for (const k of Object.keys(f) as (keyof CellFmt)[]) delete f[k]; Object.assign(f, p); }); }
  });
  scroll.addEventListener('dblclick', (e) => { const td = (e.target as HTMLElement).closest('td') as HTMLElement | null; if (td) beginEdit(td); });
  scroll.addEventListener('keydown', (e) => {
    const td = (e.target as HTMLElement).closest('td') as HTMLElement | null;
    if (!td) return;
    const move = (dr: number, dc: number) => { e.preventDefault(); e.shiftKey ? select(er + dr, ec + dc, true) : select(ar + dr, ac + dc); };
    if (editing) {
      if (e.key === 'Enter') { e.preventDefault(); endEdit(true); select(ar + 1, ac); }
      else if (e.key === 'Tab') { e.preventDefault(); endEdit(true); select(ar, ac + (e.shiftKey ? -1 : 1)); }
      else if (e.key === 'Escape') { e.preventDefault(); endEdit(false); }
      return;
    }
    const mod = e.metaKey || e.ctrlKey;
    if (o.editable && mod && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(undoStack, redoStack); }
    else if (o.editable && mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); undo(redoStack, undoStack); }
    else if (o.editable && mod && 'bi'.includes(e.key.toLowerCase()) && e.key.length === 1) { e.preventDefault(); const k = e.key.toLowerCase() as 'b' | 'i'; const on = !activeFmt()[k]; applyFmt((f) => { if (on) f[k] = 1; else delete f[k]; }); }
    else if (e.key === 'ArrowDown') move(1, 0); else if (e.key === 'ArrowUp') move(-1, 0);
    else if (e.key === 'ArrowRight') move(0, 1); else if (e.key === 'ArrowLeft') move(0, -1);
    else if (e.key === 'Tab') move(0, e.shiftKey ? -1 : 1);
    else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); beginEdit(td); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && o.editable) {
      e.preventDefault();
      const { r0, r1, c0, c1 } = bounds();
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { setValue(r, c, ''); const t = cell(r, c); if (t) paint(t, r, c); }
      formula.value = '';
    } else if (o.editable && e.key.length === 1 && !mod && !e.altKey) { e.preventDefault(); beginEdit(td, e.key); }
  });
  scroll.addEventListener('focusout', (e) => { if (editing && !editing.contains((e as FocusEvent).relatedTarget as Node)) endEdit(true); });
  formula.addEventListener('input', () => { if (!o.editable) return; setValue(ar, ac, formula.value); const td = cell(ar, ac); if (td) paint(td, ar, ac); });
  formula.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); select(ar + 1, ac); } });

  function drawTabs(): void {
    tabs.innerHTML = '';
    if (o.editable) {
      const add = node('button', 'xl-add', '+'); add.title = 'Add sheet'; add.setAttribute('aria-label', 'Add sheet');
      add.onclick = () => { snapshot(); let n = sheets.length + 1; while (sheets.some((s) => s.name === `Sheet${n}`)) n++; sheets.push({ name: `Sheet${n}`, rows: [], fmt: {} }); cur = sheets.length - 1; ar = ac = er = ec = 0; emit(); drawTabs(); draw(); };
      tabs.appendChild(add);
    }
    sheets.forEach((s, i) => {
      const b = node('button', `xl-tab${i === cur ? ' on' : ''}`, s.name);
      b.onclick = () => { if (i === cur) return; endEdit(true); cur = i; ar = ac = er = ec = 0; drawTabs(); draw(); };
      tabs.appendChild(b);
    });
    tabs.appendChild(node('span', 'xl-hint', o.editable ? '' : 'Double-click to edit'));
  }
  drawTabs();
  draw();
}
