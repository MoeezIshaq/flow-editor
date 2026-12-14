import { parseNote } from '../src/core/vault/parseNote';
import { buildGraph, resolveNote } from '../src/core/vault/graph';
import { rewriteLinksForRename, repairHeadingRename } from '../src/core/vault/linkGuardian';
import { searchNotes } from '../src/core/vault/search';

describe('parseNote', () => {
  const md = '---\ntitle: Plan\ntags: [alpha, beta]\nstatus: draft\n---\n\n# Plan\n\nSee [[Other note|label]], [[sub/Deep#Setup]], [text](./b.md#intro) and [web](https://x.com).\n\n#team/platform #todo\n\n```\n[[ignored]] #ignored\n```\n\n## Next steps\n';
  const n = parseNote('notes/plan.md', md);
  it('reads title, properties and tags (frontmatter + hashtags, not code)', () => {
    expect(n.title).toBe('Plan');
    expect(n.properties).toMatchObject({ status: 'draft' });
    expect([...n.tags].sort()).toEqual(['alpha', 'beta', 'team/platform', 'todo']);
  });
  it('collects wikilinks and markdown links to local files, not urls or code', () => {
    expect(n.links.map((l) => [l.type, l.target, l.heading ?? null])).toEqual([
      ['wikilink', 'Other note', null],
      ['wikilink', 'sub/Deep', 'Setup'],
      ['markdown', 'b.md', 'intro'],
    ]);
  });
  it('lists headings with slugs', () => {
    expect(n.headings).toEqual([{ text: 'Plan', slug: 'plan' }, { text: 'Next steps', slug: 'next-steps' }]);
  });
});

describe('graph', () => {
  const notes = [
    parseNote('a/index.md', '# Index\n\n[[Beta]] [[Missing]] [[Beta#Nope]] [[dup]]\n'),
    parseNote('a/Beta.md', '# Beta\n\nBack to [[index]]. #t\n'),
    parseNote('a/dup.md', '# dup a\n'),
    parseNote('b/dup.md', '# dup b\n'),
    parseNote('lonely.md', '# Lonely\n'),
  ];
  const g = buildGraph(notes);
  it('computes backlinks', () => {
    expect(g.backlinks['a/Beta.md']).toEqual(['a/index.md']);
    expect(g.backlinks['a/index.md']).toEqual(['a/Beta.md']);
  });
  it('reports broken links with a reason', () => {
    expect(g.broken.map((b) => [b.from, b.target, b.reason])).toEqual([
      ['a/index.md', 'Missing', 'missing-file'],
      ['a/index.md', 'Beta', 'missing-heading'],
    ]);
  });
  it('reports orphans (no links in or out)', () => {
    expect(g.orphans).toEqual(['b/dup.md', 'lonely.md']);
  });
  it('resolves ambiguous names to the nearest note', () => {
    expect(resolveNote('dup', 'a/index.md', notes.map((n) => n.path))).toBe('a/dup.md');
    expect(resolveNote('dup', 'b/x.md', notes.map((n) => n.path))).toBe('b/dup.md');
    expect(g.ambiguous).toContainEqual(expect.objectContaining({ target: 'dup' }));
  });
  it('counts tags', () => {
    expect(g.tagIndex).toEqual({ t: ['a/Beta.md'] });
  });
});

describe('link guardian', () => {
  it('rewrites markdown links when a file is moved, keeping anchors', () => {
    const out = rewriteLinksForRename('See [x](../b/old.md#h) and [y](./keep.md) and [[old]].\n', { doc: 'a/doc.md', from: 'b/old.md', to: 'c/new.md' });
    expect(out).toBe('See [x](../c/new.md#h) and [y](./keep.md) and [[new]].\n');
  });
  it('rewrites links inside the moved file itself when its own location changes', () => {
    const out = rewriteLinksForRename('[s](sibling.md)\n', { doc: 'a/x.md', from: 'a/x.md', to: 'z/x.md', docMoved: true, allPaths: ['a/sibling.md', 'z/x.md'] });
    expect(out).toBe('[s](../a/sibling.md)\n');
  });
  it('leaves urls, code and unrelated links alone', () => {
    const md = '[w](https://e.com/old.md) `[c](old.md)`\n';
    expect(rewriteLinksForRename(md, { doc: 'a.md', from: 'old.md', to: 'new.md' })).toBe(md);
  });
  it('repairs links to a renamed heading', () => {
    const out = repairHeadingRename('[a](./t.md#old-name) [[t#Old Name]] [b](./other.md#old-name)\n', { target: 't.md', doc: 'x.md', oldSlug: 'old-name', newText: 'New Name' });
    expect(out).toBe('[a](./t.md#new-name) [[t#New Name]] [b](./other.md#old-name)\n');
  });
});

describe('search', () => {
  const notes = [
    parseNote('a.md', '---\ntags: [x]\n---\n# Kubernetes guide\n\nDeploying pods on a cluster.\n'),
    parseNote('b.md', '# Cooking\n\nPods of peas and kubernetes jokes.\n'),
  ];
  const bodies: Record<string, string> = { 'a.md': '# Kubernetes guide\n\nDeploying pods on a cluster.', 'b.md': '# Cooking\n\nPods of peas and kubernetes jokes.' };
  it('ranks title matches above body matches', () => {
    expect(searchNotes(notes, bodies, 'kubernetes').map((r) => r.path)).toEqual(['a.md', 'b.md']);
  });
  it('requires all terms and supports tag filters', () => {
    expect(searchNotes(notes, bodies, 'pods peas').map((r) => r.path)).toEqual(['b.md']);
    expect(searchNotes(notes, bodies, 'pods tag:x').map((r) => r.path)).toEqual(['a.md']);
  });
});
