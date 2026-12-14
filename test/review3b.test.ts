import { openDocument } from '../src/core/document';
import { duplicateBlock, deleteBlock, moveBlock } from '../src/core/blockOps';
import { GapCursor } from '@tiptap/pm/gapcursor';

describe('spreadsheet fence keeps its other keys and rejects odd paths', () => {
  it('round-trips extra keys after an edit to the card', () => {
    const md = '```spreadsheet\npath: data/s.xlsx\nname: S\nsheet: Q3\nrange: A1:C9\n```\n';
    const s = openDocument(md);
    s.editor.state.doc.descendants((n, pos) => { if (n.type.name === 'fileCard') s.editor.view.dispatch(s.editor.state.tr.setNodeMarkup(pos, undefined, { ...n.attrs, name: 'New' })); });
    expect(s.serialize()).toBe('```spreadsheet\npath: data/s.xlsx\nname: New\nsheet: Q3\nrange: A1:C9\n```\n');
  });
  it('does not make a card for a non-file path', () => {
    const s = openDocument('```spreadsheet\npath: javascript:alert(1)\n```\n');
    let cards = 0;
    s.editor.state.doc.descendants((n) => { if (n.type.name === 'fileCard') cards++; });
    expect(cards).toBe(0);
  });
});

describe('block ops at a gap cursor after a trailing atom block', () => {
  it('act on the last block instead of throwing', () => {
    const s = openDocument('text\n\n![sheet](data.xlsx)\n');
    const doc = s.editor.state.doc;
    s.editor.view.dispatch(s.editor.state.tr.setSelection(new GapCursor(doc.resolve(doc.content.size))));
    expect(() => duplicateBlock(s.editor)).not.toThrow();
    expect(() => moveBlock(s.editor, -1)).not.toThrow();
    expect(() => deleteBlock(s.editor)).not.toThrow();
  });
});
