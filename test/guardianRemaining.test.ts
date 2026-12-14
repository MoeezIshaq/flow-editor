import { rewriteLinksForRename, rewriteLinksForMoves, expandRename } from '../src/core/vault/linkGuardian';

const all = ['a/x.md', 'b/x.md', 'a/doc.md', 'docs/one.md', 'docs/sub/two.md', 'other.md'];

describe('wikilinks are rewritten only when they resolve to the renamed note', () => {
  it('leaves [[x]] alone when it resolves to a different note with the same name', () => {
    // doc in b/ sees b/x.md as nearest, so renaming a/x.md must not touch it
    const out = rewriteLinksForRename('[[x]]\n', { doc: 'b/doc.md', from: 'a/x.md', to: 'a/y.md', allPaths: [...all, 'b/doc.md'] });
    expect(out).toBe('[[x]]\n');
  });
  it('rewrites [[x]] when it does resolve to the renamed note', () => {
    expect(rewriteLinksForRename('[[x]] and [[x|label]]\n', { doc: 'a/doc.md', from: 'a/x.md', to: 'a/y.md', allPaths: all })).toBe('[[y]] and [[y|label]]\n');
  });
  it('updates path-style wikilinks', () => {
    expect(rewriteLinksForRename('[[a/x]] [[a/x#H|l]]\n', { doc: 'other.md', from: 'a/x.md', to: 'a/y.md', allPaths: all })).toBe('[[a/y]] [[a/y#H|l]]\n');
  });
  it('switches to a path when the new bare name would become ambiguous', () => {
    const paths = [...all, 'c/y.md'];
    expect(rewriteLinksForRename('[[x]]\n', { doc: 'a/doc.md', from: 'a/x.md', to: 'a/y.md', allPaths: paths })).toBe('[[a/y]]\n');
  });
  it('rewrites a moved note to its new folder for bare links when the stem is unchanged and still unique', () => {
    expect(rewriteLinksForRename('[[one]]\n', { doc: 'other.md', from: 'docs/one.md', to: 'guides/one.md', allPaths: all })).toBe('[[one]]\n');
  });
});

describe('folder renames', () => {
  it('expands a folder move into one rename per contained note', () => {
    expect(expandRename('docs', 'guides', all)).toEqual([
      { from: 'docs/one.md', to: 'guides/one.md' },
      { from: 'docs/sub/two.md', to: 'guides/sub/two.md' },
    ]);
  });
  it('passes a plain file rename through and ignores unrelated prefixes', () => {
    expect(expandRename('other.md', 'new.md', all)).toEqual([{ from: 'other.md', to: 'new.md' }]);
    expect(expandRename('doc', 'x', all)).toEqual([]); // "docs/" is not "doc/"
  });
  it('keeps links between notes in the moved folder valid', () => {
    const ops = expandRename('docs', 'guides', ['docs/one.md', 'docs/sub/two.md']);
    expect(rewriteLinksForMoves('[t](./sub/two.md) [[two]]\n', 'docs/one.md', ops, ['docs/one.md', 'docs/sub/two.md'])).toBe('[t](./sub/two.md) [[two]]\n');
    expect(rewriteLinksForMoves('[o](../other.md)\n', 'docs/one.md', ops, ['docs/one.md', 'other.md'])).toBe('[o](../other.md)\n'.replace('../', '../'));
  });
});
