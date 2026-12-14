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
