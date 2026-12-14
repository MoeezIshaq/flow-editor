import { openDocument } from '../src/core/document';
import { moveRow, moveColumn, clearCells } from '../src/core/tableOps';

const squash = (t: string) => t.replace(/[ \t]+/g, ' ').replace(/-+/g, '---').trim();
const cursorIn = (s: ReturnType<typeof openDocument>, text: string) => {
  let pos = 0;
  s.editor.state.doc.descendants((n, p) => { if (n.isText && n.text === text) pos = p + 1; });
  s.editor.commands.setTextSelection(pos);
};
const md = '| h1 | h2 |\n| --- | --- |\n| a | b |\n| c | d |\n| e | f |\n';

describe('table row and column moves', () => {
  it('moves a body row up and down', () => {
    const s = openDocument(md);
    cursorIn(s, 'c');
    expect(moveRow(s.editor, -1)).toBe(true);
    expect(squash(s.serialize())).toBe('| h1 | h2 |\n| --- | --- |\n| c | d |\n| a | b |\n| e | f |');
    cursorIn(s, 'c');
    moveRow(s.editor, 1);
    expect(squash(s.serialize())).toBe('| h1 | h2 |\n| --- | --- |\n| a | b |\n| c | d |\n| e | f |');
  });
  it('never moves the header row or a row past the ends', () => {
    const s = openDocument(md);
    cursorIn(s, 'h1');
    expect(moveRow(s.editor, 1)).toBe(false);
    cursorIn(s, 'a');
    expect(moveRow(s.editor, -1)).toBe(false);
    cursorIn(s, 'e');
    expect(moveRow(s.editor, 1)).toBe(false);
  });
  it('moves a column left and right in every row', () => {
    const s = openDocument(md);
    cursorIn(s, 'b');
    expect(moveColumn(s.editor, -1)).toBe(true);
    expect(squash(s.serialize())).toBe('| h2 | h1 |\n| --- | --- |\n| b | a |\n| d | c |\n| f | e |');
    expect(moveColumn(s.editor, -1)).toBe(false);
  });
  it('clears the text of the selected cell without removing structure', () => {
    const s = openDocument(md);
    cursorIn(s, 'c');
    clearCells(s.editor);
    expect(squash(s.serialize())).toBe('| h1 | h2 |\n| --- | --- |\n| a | b |\n| | d |\n| e | f |');
  });
});
