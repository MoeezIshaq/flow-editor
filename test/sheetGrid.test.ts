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
