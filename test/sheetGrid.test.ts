import { colLabel, mountSheet, trimRows } from '../src/webview/sheetGrid';

const key = (el: Element, k: string, extra: object = {}) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, ...extra }));
const td = (r: number, c: number) => document.querySelector(`td[data-r="${r}"][data-c="${c}"]`) as HTMLElement;

describe('Excel-style sheet grid', () => {
  it('labels columns like Excel', () => {
    expect([0, 25, 26, 27, 701, 702].map(colLabel)).toEqual(['A', 'Z', 'AA', 'AB', 'ZZ', 'AAA']);
  });
  it('trims trailing empty cells and rows', () => {
    expect(trimRows([['a', '', ''], ['', '', ''], []])).toEqual([['a']]);
  });
  it('renders lettered columns, numbered rows, name box, formula bar and sheet tabs', () => {
    document.body.innerHTML = '<div id="h"></div>';
    mountSheet(document.getElementById('h')!, { sheets: [{ name: 'Sheet1', rows: [['x', 'y']] }, { name: 'Two', rows: [] }], editable: true, minCols: 26, minRows: 100 });
    expect(document.querySelectorAll('.xl-col').length).toBe(26);
    expect(document.querySelectorAll('.xl-row').length).toBe(100);
    expect(document.querySelector('.xl-name')!.textContent).toBe('A1');
    expect((document.querySelector('.xl-input') as HTMLInputElement).value).toBe('x');
    expect([...document.querySelectorAll('.xl-tab')].map((t) => t.textContent)).toEqual(['Sheet1', 'Two']);
  });
  it('moves with arrows, shows the cell in the formula bar, and edits by typing', () => {
    document.body.innerHTML = '<div id="h"></div>';
    const changes: any[] = [];
    mountSheet(document.getElementById('h')!, { sheets: [{ name: 'S', rows: [['x', 'y']] }], editable: true, minCols: 5, minRows: 5, onChange: (s) => changes.push(s) });
    key(td(0, 0), 'ArrowRight');
    expect(document.querySelector('.xl-name')!.textContent).toBe('B1');
    expect((document.querySelector('.xl-input') as HTMLInputElement).value).toBe('y');
    key(td(0, 1), 'ArrowDown');
    key(td(1, 1), '7');
    td(1, 1).textContent = '75';
    key(td(1, 1), 'Enter');
    expect(changes.pop()).toEqual([{ name: 'S', rows: [['x', 'y'], ['', '75']] }]);
    expect(document.querySelector('.xl-name')!.textContent).toBe('B3');
  });
  it('read-only (embedded) mode never edits and hints how to', () => {
    document.body.innerHTML = '<div id="h"></div>';
    const changes: any[] = [];
    mountSheet(document.getElementById('h')!, { sheets: [{ name: 'S', rows: [['x']] }], editable: false, minCols: 3, minRows: 3, onChange: (s) => changes.push(s) });
    key(td(0, 0), 'q');
    expect(td(0, 0).classList.contains('editing')).toBe(false);
    expect(changes).toEqual([]);
    expect(document.querySelector('.xl-hint')!.textContent).toBe('Double-click to edit');
  });
});

import { readWorkbook, writeWorkbook, formatValue } from '../src/core/editors/xlsx';
import { stepDecimals } from '../src/webview/sheetGrid';

describe('sheet formatting', () => {
  it('formats numbers like Excel', () => {
    expect(formatValue('1234.5', '$#,##0.00')).toBe('$1,234.50');
    expect(formatValue('0.256', '0.0%')).toBe('25.6%');
    expect(formatValue('abc', '0.00')).toBe('abc');
    expect(stepDecimals('0.00', 1)).toBe('0.000');
    expect(stepDecimals(undefined, 1)).toBe('0.0');
    expect(stepDecimals('0.00%', -1)).toBe('0.0%');
  });
  it('keeps bold, colours, alignment and number formats through an xlsx round trip', async () => {
    const fmt = { '0,0': { b: 1 as const, color: '#ff0000', fill: '#ffff00', h: 'center' as const, nf: '$#,##0.00', size: 14 } };
    const back = await readWorkbook(await writeWorkbook([{ name: 'S', rows: [['5']], fmt }]));
    expect(back[0].fmt).toEqual(fmt);
  });
  it('the toolbar applies bold to the selected range and reports it for saving; undo reverts', () => {
    document.body.innerHTML = '<div id="h"></div>';
    const changes: any[] = [];
    mountSheet(document.getElementById('h')!, { sheets: [{ name: 'S', rows: [['a', 'b']] }], editable: true, minCols: 5, minRows: 5, onChange: (s) => changes.push(s) });
    expect(document.querySelector('.xl-toolbar')).toBeTruthy();
    const mousedown = (el: Element, extra = {}) => el.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, ...extra }));
    mousedown(td(0, 0)); mousedown(td(0, 1), { shiftKey: true });
    expect(document.querySelector('.xl-name')!.textContent).toBe('A1:B1');
    (document.querySelector('[aria-label="Bold"]') as HTMLElement).click();
    expect(changes.pop()[0].fmt).toEqual({ '0,0': { b: 1 }, '0,1': { b: 1 } });
    expect(td(0, 1).style.fontWeight).toBe('700');
    (document.querySelector('[aria-label="Undo"]') as HTMLElement).click();
    expect(td(0, 1).style.fontWeight).toBe('');
  });
});

describe('toolbar icons and tools', () => {
  it('has paint format, clear formatting, number format, colours, borders and alignment, each with an svg icon and no emoji', () => {
    document.body.innerHTML = '<div id="h"></div>';
    mountSheet(document.getElementById('h')!, { sheets: [{ name: 'S', rows: [] }], editable: true, minCols: 3, minRows: 3 });
    for (const l of ['Paint format', 'Clear formatting', 'Format as currency', 'Decrease decimal places', 'Increase decimal places', 'Number format', 'Text colour', 'Fill colour', 'Borders', 'Align left', 'Align bottom', 'Wrap text']) expect(document.querySelector(`.xl-toolbar [aria-label="${l}"]`)).toBeTruthy();
    expect(document.querySelectorAll('.xl-toolbar svg').length).toBeGreaterThan(12);
    expect(document.querySelector('.xl-toolbar')!.textContent).not.toMatch(/[←-⇿■-◿]/);
  });
  it('paint format copies a cell look to the next clicked cell; borders round trip through xlsx', async () => {
    document.body.innerHTML = '<div id="h"></div>';
    const changes: any[] = [];
    mountSheet(document.getElementById('h')!, { sheets: [{ name: 'S', rows: [['a', 'b']], fmt: { '0,0': { b: 1, bd: 1 } } }], editable: true, minCols: 3, minRows: 3, onChange: (s) => changes.push(s) });
    const md = (r: number, c: number) => td(r, c).dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    md(0, 0);
    (document.querySelector('[aria-label="Paint format"]') as HTMLElement).click();
    md(0, 1);
    expect(changes.pop()[0].fmt['0,1']).toEqual({ b: 1, bd: 1 });
    const back = await readWorkbook(await writeWorkbook([{ name: 'S', rows: [['a']], fmt: { '0,0': { bd: 1 } } }]));
    expect(back[0].fmt).toEqual({ '0,0': { bd: 1 } });
  });
});

it('a filled cell without a text colour gets dark text so it stays readable in dark mode', () => {
  document.body.innerHTML = '<div id="h"></div>';
  mountSheet(document.getElementById('h')!, { sheets: [{ name: 'S', rows: [['a']], fmt: { '0,0': { fill: '#e0e7ff' } } }], editable: false, minCols: 2, minRows: 2 });
  expect(td(0, 0).style.color).toBe('rgb(31, 31, 31)');
});
