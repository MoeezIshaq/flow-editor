import type { Editor } from '@tiptap/core';
import type { Node } from '@tiptap/pm/model';

/** Sorts body rows by the column containing the cursor (numeric-aware). Header row stays first. */
export function sortTableByColumn(editor: Editor, ascending: boolean): boolean {
  const { $from } = editor.state.selection;
  let tableDepth = -1;
  let col = 0;
  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if (name === 'tableCell' || name === 'tableHeader') col = $from.index(d - 1);
    if (name === 'table') { tableDepth = d; break; }
  }
  if (tableDepth < 0) return false;
  const table = $from.node(tableDepth);
  const rows: Node[] = [];
  table.forEach((r) => rows.push(r));
  const [head, ...body] = rows;
  const sign = ascending ? 1 : -1;
  body.sort((a, b) => sign * a.child(col).textContent.localeCompare(b.child(col).textContent, undefined, { numeric: true }));
  const start = $from.before(tableDepth);
  editor.view.dispatch(editor.state.tr.replaceWith(start, start + table.nodeSize, table.type.create(table.attrs, [head, ...body])));
  return true;
}

interface Ctx { depth: number; table: Node; row: number; col: number }

function tableCtx(editor: Editor): Ctx | null {
  const { $from } = editor.state.selection;
  let row = -1, col = -1;
  for (let d = $from.depth; d > 0; d--) {
    const name = $from.node(d).type.name;
    if (name === 'tableCell' || name === 'tableHeader') col = $from.index(d - 1);
    if (name === 'tableRow') row = $from.index(d - 1);
    if (name === 'table') return { depth: d, table: $from.node(d), row, col };
  }
  return null;
}

const replaceTable = (editor: Editor, ctx: Ctx, next: Node) => {
  const start = editor.state.selection.$from.before(ctx.depth);
  editor.view.dispatch(editor.state.tr.replaceWith(start, start + ctx.table.nodeSize, next));
};

/** Moves the current body row up (-1) or down (+1). The header row never moves and nothing moves past an end. */
export function moveRow(editor: Editor, dir: -1 | 1): boolean {
  const c = tableCtx(editor);
  if (!c || c.row < 1) return false;
  const j = c.row + dir;
  if (j < 1 || j >= c.table.childCount) return false;
  const rows: Node[] = [];
  c.table.forEach((r) => rows.push(r));
  [rows[c.row], rows[j]] = [rows[j], rows[c.row]];
  replaceTable(editor, c, c.table.type.create(c.table.attrs, rows));
  return true;
}

/** Moves the current column left (-1) or right (+1) in every row. */
export function moveColumn(editor: Editor, dir: -1 | 1): boolean {
  const c = tableCtx(editor);
  if (!c || c.col < 0) return false;
  const j = c.col + dir;
  const width = c.table.firstChild?.childCount ?? 0;
  if (j < 0 || j >= width) return false;
  const rows: Node[] = [];
  c.table.forEach((r) => {
    const cells: Node[] = [];
    r.forEach((cell) => cells.push(cell));
    [cells[c.col], cells[j]] = [cells[j], cells[c.col]];
    rows.push(r.type.create(r.attrs, cells));
  });
  replaceTable(editor, c, c.table.type.create(c.table.attrs, rows));
  return true;
}

/** Empties the selected cell's text (all cells of the row when the selection spans a row), keeping the structure. */
export function clearCells(editor: Editor): boolean {
  const c = tableCtx(editor);
  if (!c || c.row < 0) return false;
  const rows: Node[] = [];
  c.table.forEach((r, _o, ri) => {
    if (ri !== c.row) return void rows.push(r);
    const cells: Node[] = [];
    r.forEach((cell, _o2, ci) => {
      const target = c.col < 0 || ci === c.col;
      cells.push(target ? cell.type.create(cell.attrs, cell.type.schema.nodes.paragraph.create()) : cell);
    });
    rows.push(r.type.create(r.attrs, cells));
  });
  replaceTable(editor, c, c.table.type.create(c.table.attrs, rows));
  return true;
}

/** CSV of the table that contains the cursor (cells quoted when needed), or null outside a table. */
export function tableToCsv(editor: Editor): string | null {
  const c = tableCtx(editor);
  if (!c) return null;
  const rows: string[] = [];
  c.table.forEach((r) => {
    const cells: string[] = [];
    r.forEach((cell) => cells.push(/[",\n]/.test(cell.textContent) ? `"${cell.textContent.replace(/"/g, '""')}"` : cell.textContent));
    rows.push(cells.join(','));
  });
  return rows.join('\n') + '\n';
}
