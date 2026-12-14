import { openDocument } from '../src/core/document';
import { findAll, replaceAll } from '../src/core/find';

describe('find and replace', () => {
  it('finds case-insensitive matches across blocks with positions', () => {
    const s = openDocument('Foo bar.\n\nanother foo here\n');
    const hits = findAll(s.editor.state.doc, 'foo');
    expect(hits).toHaveLength(2);
    expect(s.editor.state.doc.textBetween(hits[0].from, hits[0].to)).toBe('Foo');
  });
  it('supports case sensitive search', () => {
    const s = openDocument('Foo foo\n');
    expect(findAll(s.editor.state.doc, 'foo', { caseSensitive: true })).toHaveLength(1);
  });
  it('replaces all matches and only changes the touched blocks on save', () => {
    const s = openDocument('Foo here\n\n* keep\n* me\n\nfoo again\n');
    replaceAll(s.editor, 'foo', 'bar');
    expect(s.serialize()).toBe('bar here\n\n* keep\n* me\n\nbar again\n');
  });
  it('returns nothing for an empty query', () => {
    const s = openDocument('x\n');
    expect(findAll(s.editor.state.doc, '')).toEqual([]);
  });
});
