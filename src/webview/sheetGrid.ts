/** Excel-style grid (name box, formula bar, lettered columns, numbered rows, sheet tabs). Shared by the spreadsheet editor and the note's embedded card. */
export interface GridSheet { name: string; rows: string[][] }
export interface GridOpts { sheets: GridSheet[]; editable: boolean; minCols: number; minRows: number; onChange?: (sheets: GridSheet[]) => void }

export const colLabel = (n: number): string => { let s = ''; for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
const node = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/** Drops trailing empty cells and rows so a saved sheet does not grow with the visible grid. */
export function trimRows(rows: string[][]): string[][] {
  const out = rows.map((r) => { const c = [...r]; while (c.length && c[c.length - 1] === '') c.pop(); return c; });
  while (out.length && !out[out.length - 1].length) out.pop();
  return out;
}

export function mountSheet(host: HTMLElement, o: GridOpts): void {
  host.innerHTML = '';
  const sheets = o.sheets.map((s) => ({ name: s.name, rows: s.rows.map((r) => [...r]) }));
  let cur = 0, ar = 0, ac = 0, editing: HTMLElement | null = null;
  const root = node('div', `xl${o.editable ? ' editable' : ''}`);
  const bar = node('div', 'xl-formula');
  const nameBox = node('span', 'xl-name');
  const fx = node('span', 'xl-fx', 'fx');
  const formula = node('input', 'xl-input');
  formula.readOnly = !o.editable; formula.setAttribute('aria-label', 'Formula bar');
  bar.append(nameBox, fx, formula);
  const scroll = node('div', 'xl-scroll');
  const tabs = node('div', 'xl-tabs');
  root.append(bar, scroll, tabs);
  host.append(root);

  const rowsOf = () => sheets[cur].rows;
  const emit = () => o.onChange?.(sheets.map((s) => ({ name: s.name, rows: trimRows(s.rows) })));
  const cell = (r: number, c: number) => scroll.querySelector<HTMLElement>(`td[data-r="${r}"][data-c="${c}"]`);
  const value = (r: number, c: number) => rowsOf()[r]?.[c] ?? '';
  const setValue = (r: number, c: number, v: string) => {
    const rows = rowsOf();
    while (rows.length <= r) rows.push([]);
    while (rows[r].length <= c) rows[r].push('');
    if (rows[r][c] === v) return;
    rows[r][c] = v;
    emit();
  };

  function select(r: number, c: number): void {
    const prev = cell(ar, ac);
    prev?.classList.remove('sel');
    ar = Math.max(0, r); ac = Math.max(0, c);
    const td = cell(ar, ac);
    if (!td) return;
    td.classList.add('sel');
    scroll.querySelectorAll('.xl-hl').forEach((e) => e.classList.remove('xl-hl'));
    scroll.querySelector(`th[data-col="${ac}"]`)?.classList.add('xl-hl');
    scroll.querySelector(`th[data-row="${ar}"]`)?.classList.add('xl-hl');
    nameBox.textContent = `${colLabel(ac)}${ar + 1}`;
    formula.value = value(ar, ac);
    td.focus({ preventScroll: true });
    td.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  function beginEdit(td: HTMLElement, replace?: string): void {
    if (!o.editable || editing) return;
    editing = td;
    td.contentEditable = 'true';
    td.classList.add('editing');
    if (replace !== undefined) td.textContent = replace;
    td.focus();
    const sel = window.getSelection?.();
    if (sel && td.firstChild) { sel.selectAllChildren(td); sel.collapseToEnd(); }
  }
  function endEdit(commit: boolean): void {
    const td = editing;
    if (!td) return;
    editing = null;
    const r = Number(td.dataset.r), c = Number(td.dataset.c);
    if (commit) setValue(r, c, td.textContent ?? ''); else td.textContent = value(r, c);
    td.contentEditable = 'false';
    td.classList.remove('editing');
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
        td.textContent = rows[r]?.[c] ?? '';
      }
    }
    scroll.innerHTML = '';
    scroll.appendChild(table);
    select(ar, ac);
  }

  scroll.addEventListener('mousedown', (e) => {
    const td = (e.target as HTMLElement).closest('td') as HTMLElement | null;
    if (!td) return;
    if (editing && editing !== td) endEdit(true);
    if (editing === td) return;
    select(Number(td.dataset.r), Number(td.dataset.c));
    e.preventDefault();
  });
  scroll.addEventListener('dblclick', (e) => { const td = (e.target as HTMLElement).closest('td') as HTMLElement | null; if (td) beginEdit(td); });
  scroll.addEventListener('keydown', (e) => {
    const td = (e.target as HTMLElement).closest('td') as HTMLElement | null;
    if (!td) return;
    const move = (dr: number, dc: number) => { e.preventDefault(); select(ar + dr, ac + dc); };
    if (editing) {
      if (e.key === 'Enter') { e.preventDefault(); endEdit(true); select(ar + 1, ac); }
      else if (e.key === 'Tab') { e.preventDefault(); endEdit(true); select(ar, ac + (e.shiftKey ? -1 : 1)); }
      else if (e.key === 'Escape') { e.preventDefault(); endEdit(false); }
      return;
    }
    if (e.key === 'ArrowDown') move(1, 0); else if (e.key === 'ArrowUp') move(-1, 0);
    else if (e.key === 'ArrowRight') move(0, 1); else if (e.key === 'ArrowLeft') move(0, -1);
    else if (e.key === 'Tab') move(0, e.shiftKey ? -1 : 1);
    else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); beginEdit(td); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && o.editable) { e.preventDefault(); setValue(ar, ac, ''); td.textContent = ''; formula.value = ''; }
    else if (o.editable && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); beginEdit(td, e.key); }
  });
  scroll.addEventListener('focusout', (e) => { if (editing && !editing.contains((e as FocusEvent).relatedTarget as Node)) endEdit(true); });
  formula.addEventListener('input', () => { if (!o.editable) return; setValue(ar, ac, formula.value); const td = cell(ar, ac); if (td) td.textContent = formula.value; });
  formula.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); select(ar + 1, ac); } });

  function drawTabs(): void {
    tabs.innerHTML = '';
    if (o.editable) {
      const add = node('button', 'xl-add', '+'); add.title = 'Add sheet'; add.setAttribute('aria-label', 'Add sheet');
      add.onclick = () => { let n = sheets.length + 1; while (sheets.some((s) => s.name === `Sheet${n}`)) n++; sheets.push({ name: `Sheet${n}`, rows: [] }); cur = sheets.length - 1; ar = ac = 0; emit(); drawTabs(); draw(); };
      tabs.appendChild(add);
    }
    sheets.forEach((s, i) => {
      const b = node('button', `xl-tab${i === cur ? ' on' : ''}`, s.name);
      b.onclick = () => { if (i === cur) return; endEdit(true); cur = i; ar = ac = 0; drawTabs(); draw(); };
      tabs.appendChild(b);
    });
    tabs.appendChild(node('span', 'xl-hint', o.editable ? '' : 'Double-click to edit'));
  }
  drawTabs();
  draw();
}
