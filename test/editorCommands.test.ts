import { openDocument } from '../src/core/document';
import { duplicateBlock, moveBlock, deleteBlock, currentBlockIndex } from '../src/core/blockOps';
import { removeHardLineBreaks } from '../src/core/textOps';
import { SLASH_ITEMS, filterSlash } from '../src/core/slash';

const cursorIn = (s: ReturnType<typeof openDocument>, text: string) => {
  let pos = 0;
  s.editor.state.doc.descendants((n, p) => { if (n.isText && n.text!.includes(text)) pos = p + 1; });
  s.editor.commands.setTextSelection(pos);
};

describe('block actions', () => {
  const md = 'one\n\ntwo\n\nthree\n';
  it('duplicates the block under the cursor', () => {
    const s = openDocument(md);
    cursorIn(s, 'two');
    duplicateBlock(s.editor);
    expect(s.serialize()).toBe('one\n\ntwo\n\ntwo\n\nthree\n');
  });
  it('moves a block up and down', () => {
    const s = openDocument(md);
    cursorIn(s, 'two');
    moveBlock(s.editor, -1);
    expect(s.serialize()).toBe('two\n\none\n\nthree\n');
    cursorIn(s, 'one');
    moveBlock(s.editor, 1);
    expect(s.serialize()).toBe('two\n\nthree\n\none\n');
  });
  it('does not move past the ends', () => {
    const s = openDocument(md);
    cursorIn(s, 'one');
    expect(moveBlock(s.editor, -1)).toBe(false);
  });
  it('deletes the block under the cursor', () => {
    const s = openDocument(md);
    cursorIn(s, 'two');
    deleteBlock(s.editor);
    expect(s.serialize()).toBe('one\n\nthree\n');
  });
  it('reports the index of the current top-level block', () => {
    const s = openDocument(md);
    cursorIn(s, 'three');
    expect(currentBlockIndex(s.editor)).toBe(2);
  });
});

describe('remove hard line breaks', () => {
  it('unwraps wrapped paragraphs but keeps structure', () => {
    const md = 'a long\nwrapped line\n\n* item one\n  continues\n* item two\n\n```\nkeep\nthis\n```\n\n| a | b |\n|---|---|\n\nend\nhere\n';
    expect(removeHardLineBreaks(md)).toBe('a long wrapped line\n\n* item one continues\n* item two\n\n```\nkeep\nthis\n```\n\n| a | b |\n|---|---|\n\nend here\n');
  });
  it('keeps deliberate hard breaks (two spaces or backslash)', () => {
    expect(removeHardLineBreaks('a  \nb\\\nc\n')).toBe('a  \nb\\\nc\n');
  });
});

describe('slash menu', () => {
  it('offers the core blocks', () => {
    const labels = SLASH_ITEMS.map((i) => i.label);
    for (const l of ['Heading 1', 'Bullet list', 'Task list', 'Code block', 'Table', 'Divider', 'Alert: Note', 'Panels', 'Table of contents', 'Mermaid diagram']) expect(labels).toContain(l);
  });
  it('filters by typed text, prefix first', () => {
    expect(filterSlash('hea').map((i) => i.label)).toEqual(['Heading 1', 'Heading 2', 'Heading 3']);
    expect(filterSlash('zzz')).toEqual([]);
    expect(filterSlash('').length).toBe(SLASH_ITEMS.length);
  });
});
