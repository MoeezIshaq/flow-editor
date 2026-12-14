import { openDocument } from '../src/core/document';
import { sortTableByColumn } from '../src/core/tableOps';

const cursorInCell = (s: ReturnType<typeof openDocument>, text: string) => {
  let pos = 0;
  s.editor.state.doc.descendants((n, p) => { if (n.isText && n.text === text) pos = p + 1; });
  s.editor.commands.setTextSelection(pos);
};

const squash = (t: string) => t.replace(/[ \t]+/g, ' ').replace(/-+/g, '---');

describe('table sort', () => {
  const md = '| name | n |\n| --- | --- |\n| b | 10 |\n| a | 2 |\n| c | 1 |\n';
  it('sorts rows A→Z by the column holding the cursor, keeping the header', () => {
    const s = openDocument(md);
    cursorInCell(s, 'b');
    sortTableByColumn(s.editor, true);
    expect(squash(s.serialize())).toContain('| a | 2 |\n| b | 10 |\n| c | 1 |');
  });
  it('sorts Z→A and numerically when values are numbers', () => {
    const s = openDocument(md);
    cursorInCell(s, '10');
    sortTableByColumn(s.editor, false);
    expect(squash(s.serialize())).toContain('| b | 10 |\n| a | 2 |\n| c | 1 |');
  });
  it('does nothing outside a table', () => {
    const s = openDocument('plain\n');
    expect(sortTableByColumn(s.editor, true)).toBe(false);
  });
});
