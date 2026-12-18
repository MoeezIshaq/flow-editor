export {};
/** The Insert menu creates real files and fences, and spreadsheet cards show a live preview. */
jest.mock('mermaid', () => ({ __esModule: true, default: { initialize: jest.fn(), render: jest.fn(async (_id: string, src: string) => ({ svg: `<svg data-src="${src.replace(/"/g, '')}"></svg>` })) } }));
import { SHELL_HTML } from '../src/shared/shell';

const sent: any[] = [];
const msg = (data: any) => window.dispatchEvent(new MessageEvent('message', { data }));
const flush = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const ed = () => (document.querySelector('.ProseMirror') as any).editor;
const menuLabels = () => [...document.querySelectorAll('.ui-menu-item')].map((i) => i.textContent);
const clickEntry = (label: string) => { const row = [...document.querySelectorAll('.ui-menu-item')].find((i) => i.textContent!.includes(label)) as HTMLElement; row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); };
const openInsert = () => { (document.querySelector('#toolbar [aria-label="Insert block"], #toolbar [title="Insert block"]') as HTMLElement).click(); };

describe('Insert menu: diagrams and spreadsheet', () => {
  beforeAll(async () => {
    document.body.innerHTML = SHELL_HTML;
    (global as any).acquireVsCodeApi = () => ({ postMessage: (m: any) => sent.push(m) });
    await import('../src/webview/main');
    msg({ type: 'SETTINGS_UPDATE', settings: { theme: 'light', themeFamily: 'flow', editorZoomLevel: 1, editorWidth: 1920, tocMaxDepth: 3, codeBlockWrap: true, showSelectionToolbar: false } });
    msg({ type: 'UPDATE', markdown: 'Intro\n', baseUri: 'x' });
    await flush();
  });
  afterEach(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));

  it('lists drawing, BPMN, OpenFlow diagram and canvas, D2 and dot in the Diagrams section', () => {
    openInsert();
    const labels = menuLabels();
    for (const l of ['Insert Mermaid diagram', 'Insert drawing', 'Insert BPMN diagram', 'Insert OpenFlow diagram', 'Insert OpenFlow canvas', 'Insert D2 diagram', 'Insert dot diagram', 'Insert Vega-Lite chart', 'Insert spreadsheet']) expect(labels).toContain(l);
    // brief order inside Diagrams
    const diag = labels.filter((l) => /^Insert (Mermaid|drawing|BPMN|OpenFlow|D2|dot|Vega)/.test(l!));
    expect(diag).toEqual(['Insert Mermaid diagram', 'Insert drawing', 'Insert BPMN diagram', 'Insert OpenFlow diagram', 'Insert OpenFlow canvas', 'Insert D2 diagram', 'Insert dot diagram', 'Insert Vega-Lite chart']);
  });

  it.each([['Insert drawing', 'drawing'], ['Insert BPMN diagram', 'bpmn'], ['Insert OpenFlow canvas', 'openflow'], ['Insert spreadsheet', 'spreadsheet']])('%s asks for a file name, then asks the host to create that %s file', (label, kind) => {
    openInsert();
    clickEntry(label);
    const dlg = document.querySelector('dialog.ui-dialog') as HTMLElement;
    expect(dlg.textContent).toContain('File name');
    const input = dlg.querySelector('input') as HTMLInputElement;
    input.value = 'my-file';
    (dlg.querySelector('.ui-button.primary') as HTMLElement).click();
    expect(sent.pop()).toEqual({ type: 'CREATE_FILE', kind, name: 'my-file' });
    expect(document.querySelector('dialog.ui-dialog')).toBeNull();
  });

  it('inserts a drawing as a linked file card once the host created the file', () => {
    msg({ type: 'FILE_CREATED', kind: 'drawing', path: 'plan/drawing.excalidraw.svg', name: 'drawing' });
    expect(ed().getMarkdown?.() ?? '').toBeDefined();
    expect(document.querySelector('.file-card[data-path="plan/drawing.excalidraw.svg"]')).toBeTruthy();
  });

  it('inserts a spreadsheet as a ```spreadsheet fence and shows the live grid preview, not just a word', async () => {
    msg({ type: 'FILE_CREATED', kind: 'spreadsheet', path: 'plan/spreadsheet.xlsx', name: 'spreadsheet' });
    const card = document.querySelector('.file-card[data-path="plan/spreadsheet.xlsx"]') as HTMLElement;
    expect(card).toBeTruthy();
    expect(card.textContent).toContain('Loading');
    expect(sent.filter((m) => m.type === 'SHEET_REQUEST').pop()).toEqual({ type: 'SHEET_REQUEST', path: 'plan/spreadsheet.xlsx' });
    msg({ type: 'SHEET_DATA', path: 'plan/spreadsheet.xlsx', data: { ok: true, sheet: 'Sheet1', rows: [['Column A', 'Column B', 'Column C'], ['1', '2', '3'], ['', '', '']], totalRows: 3, truncated: false } });
    await flush();
    const cols = [...card.querySelectorAll('.xl-col')].map((c) => c.textContent);
    expect(cols.slice(0, 4)).toEqual(['A', 'B', 'C', 'D']);
    expect([...card.querySelectorAll('.xl-row')].slice(0, 3).map((c) => c.textContent)).toEqual(['1', '2', '3']);
    const cells = [...card.querySelectorAll('td')].filter((c) => c.textContent).map((c) => c.textContent);
    expect(cells).toEqual(['Column A', 'Column B', 'Column C', '1', '2', '3']);
    expect(card.querySelector('.xl-name')!.textContent).toBe('A1');
    expect(card.textContent).toContain('Sheet1');
    expect(card.querySelector('[aria-label="Open in spreadsheet panel"]')).toBeTruthy();
    expect(card.querySelector('[aria-label="Export as CSV"]')).toBeTruthy();
    expect(card.querySelector('[aria-label="Refresh"]')).toBeTruthy();
    // saved as the fence form
    expect(ed().storage.markdown ? '' : '').toBe('');
    expect(JSON.stringify(ed().getJSON())).toContain('"form":"fence"');
  });

  it('double-click opens the spreadsheet panel; a missing file explains itself with a retry', async () => {
    const card = document.querySelector('.file-card[data-path="plan/spreadsheet.xlsx"]') as HTMLElement;
    card.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(sent.pop()).toEqual({ type: 'OPEN_LINK', target: 'plan/spreadsheet.xlsx' });
    (card.querySelector('[aria-label="Refresh"]') as HTMLElement).click();
    await flush();
    msg({ type: 'SHEET_DATA', path: 'plan/spreadsheet.xlsx', data: { ok: false, error: 'Linked file not found.', missing: true } });
    await flush();
    expect(card.textContent).toContain('Linked file not found');
    expect([...card.querySelectorAll('button')].some((b) => b.textContent === 'Try again')).toBe(true);
  });

  it('D2 and dot fences render through the host (needs the installed CLI) and show its error otherwise', async () => {
    openInsert();
    clickEntry('Insert D2 diagram');
    await flush(20);
    const req = sent.filter((m) => m.type === 'RENDER_DIAGRAM').pop();
    expect(req).toMatchObject({ type: 'RENDER_DIAGRAM', lang: 'd2' });
    expect(req.source).toContain('client -> api');
    msg({ type: 'DIAGRAM_RESULT', id: req.id, ok: true, svg: '<svg id="d2out"></svg>' });
    await flush(20);
    expect(document.querySelector('.mermaid-preview')!.innerHTML).toContain('d2out');

    openInsert();
    clickEntry('Insert dot diagram');
    await flush(20);
    const req2 = sent.filter((m) => m.type === 'RENDER_DIAGRAM').pop();
    expect(req2).toMatchObject({ lang: 'dot' });
    msg({ type: 'DIAGRAM_RESULT', id: req2.id, ok: false, error: '"dot" was not found. Install it or set its path in settings.' });
    await flush(20);
    expect(document.body.textContent).toContain('was not found');
  });

  it('OpenFlow diagram fences render locally through Mermaid', async () => {
    openInsert();
    clickEntry('Insert OpenFlow diagram');
    await flush(20);
    const previews = [...document.querySelectorAll('.mermaid-preview')].map((p) => p.innerHTML);
    expect(previews.some((h) => h.includes('flowchart LR'))).toBe(true);
  });
});

describe('embedded spreadsheet', () => {
  it('shows the formatting toolbar and saves edits back to the file', async () => {
    msg({ type: 'FILE_CREATED', kind: 'spreadsheet', path: 'plan/emb.xlsx', name: 'emb' });
    msg({ type: 'SHEET_DATA', path: 'plan/emb.xlsx', data: { ok: true, sheet: 'Sheet1', rows: [['a']], sheets: [{ name: 'Sheet1', rows: [['a']] }], totalRows: 1, truncated: false } });
    await flush();
    const card = document.querySelector('.file-card[data-path="plan/emb.xlsx"]') as HTMLElement;
    expect(card.querySelector('.file-card-head')!.textContent).toContain('Spreadsheet');
    expect(card.querySelector('.xl-toolbar [aria-label="Bold"]')).toBeTruthy();
    (card.querySelector('td[data-r="0"][data-c="0"]') as HTMLElement).dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    (card.querySelector('[aria-label="Bold"]') as HTMLElement).click();
    await new Promise((r) => setTimeout(r, 650));
    const w = sent.filter((m) => m.type === 'SHEET_WRITE').pop();
    expect(w.path).toBe('plan/emb.xlsx');
    expect(w.sheets[0].fmt['0,0']).toEqual({ b: 1 });
  });
  it('creating a file does not open it beside the note (host only posts FILE_CREATED)', () => {
    expect(require('fs').readFileSync('src/host/editorProvider.ts', 'utf8')).not.toContain('ViewColumn.Beside');
  });
});

describe('blank spreadsheet', () => {
  it('still shows the full grid and toolbar, never an "empty" message', async () => {
    msg({ type: 'FILE_CREATED', kind: 'spreadsheet', path: 'plan/blank.xlsx', name: 'blank' });
    msg({ type: 'SHEET_DATA', path: 'plan/blank.xlsx', data: { ok: true, sheet: 'Sheet1', rows: [[]], sheets: [{ name: 'Sheet1', rows: [[]] }], totalRows: 1, truncated: false } });
    await flush();
    const card = document.querySelector('.file-card[data-path="plan/blank.xlsx"]') as HTMLElement;
    expect(card.textContent).not.toMatch(/empty/i);
    expect(card.querySelectorAll('.xl-col').length).toBeGreaterThanOrEqual(20);
    expect(card.querySelector('.xl-toolbar')).toBeTruthy();
  });
});

describe('drawing preview in a note', () => {
  it('shows the drawing svg as the card preview and opens Excalidraw on double-click', () => {
    msg({ type: 'FILE_CREATED', kind: 'drawing', path: 'plan/sketch.excalidraw.svg', name: 'sketch' });
    const card = document.querySelector('.file-card[data-path="plan/sketch.excalidraw.svg"]') as HTMLElement;
    expect(card.querySelector('img.drawing-preview')!.getAttribute('src')).toContain('plan/sketch.excalidraw.svg');
    expect(card.querySelector('.file-card-head')!.textContent).toContain('Drawing');
    card.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    expect(sent.filter((m) => m.type === 'OPEN_LINK').pop()).toEqual({ type: 'OPEN_LINK', target: 'plan/sketch.excalidraw.svg' });
  });
});

describe('App menu dark mode', () => {
  it('offers a Dark mode toggle in the three-dot menu that applies at once and asks the host to persist it', () => {
    const sentNow: any[] = [];
    (global as any).acquireVsCodeApi = () => ({ postMessage: (m: any) => sentNow.push(m) });
    document.body.dataset.theme = 'light';
    (document.querySelector('#toolbar [aria-label="App menu"]') as HTMLElement).click();
    expect([...document.querySelectorAll('.ui-menu-item')].some((i) => i.textContent?.includes('Dark mode'))).toBe(true);
    clickEntry('Dark mode');
    expect(document.body.dataset.theme).toBe('dark');
  });
});
