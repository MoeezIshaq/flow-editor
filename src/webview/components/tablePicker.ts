import { el } from '../state';
import { openPopoverAt } from './popover';

/** 8x8 grid: hover or arrow keys light a columns x rows rectangle with a live "C x R" readout; click/Enter inserts; Escape cancels. */
export function openTablePicker(anchor: HTMLElement, insert: (cols: number, rows: number) => void, customSize: () => void): void {
  const root = el('div', 'ui-table-picker');
  const grid = el('div', 'ui-table-picker-grid');
  const readout = el('div', 'ui-table-picker-readout', '3 × 2');
  const cells: HTMLElement[] = [];
  let cols = 3, rows = 2;
  const light = (c: number, r: number) => {
    cols = c; rows = r;
    cells.forEach((cell, i) => cell.classList.toggle('on', i % 8 < c && Math.floor(i / 8) < r));
    readout.textContent = `${c} × ${r}`;
  };
  for (let i = 0; i < 64; i++) {
    const cell = el('div', 'ui-table-picker-cell');
    cell.onmouseenter = () => light((i % 8) + 1, Math.floor(i / 8) + 1);
    cell.onmousedown = (e) => { e.preventDefault(); pop.close(); insert(cols, rows); };
    cells.push(cell); grid.appendChild(cell);
  }
  const custom = el('button', 'ui-button ghost', 'Custom size…');
  custom.style.cssText = 'width:100%;margin-top:6px';
  custom.onclick = () => { pop.close(); customSize(); };
  root.append(grid, readout, custom);
  root.tabIndex = 0;
  root.onkeydown = (e) => {
    if (e.key === 'ArrowRight') light(Math.min(8, cols + 1), rows);
    else if (e.key === 'ArrowLeft') light(Math.max(1, cols - 1), rows);
    else if (e.key === 'ArrowDown') light(cols, Math.min(8, rows + 1));
    else if (e.key === 'ArrowUp') light(cols, Math.max(1, rows - 1));
    else if (e.key === 'Enter') { pop.close(); insert(cols, rows); } else return;
    e.preventDefault();
  };
  const pop = openPopoverAt(anchor, root);
  light(3, 2);
  root.focus();
}
