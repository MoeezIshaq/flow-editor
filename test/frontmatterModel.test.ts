import { parseProps, setProp, removeProp, addTag, removeTag, STATUSES, CATEGORY_COLOURS, previewText } from '../src/core/frontmatterModel';
import { outgoingLinks, brokenLinks } from '../src/core/panelData';

describe('frontmatter properties model', () => {
  it('parses yaml into properties and reports invalid yaml instead of throwing', () => {
    expect(parseProps('title: Hi\ntags: [a, b]\n')).toEqual({ ok: true, props: { title: 'Hi', tags: ['a', 'b'] } });
    const bad = parseProps('title: [unclosed\n');
    expect(bad.ok).toBe(false);
    expect((bad as any).error).toMatch(/./);
  });
  it('treats empty and non-object yaml as no properties', () => {
    expect(parseProps('')).toEqual({ ok: true, props: {} });
    expect(parseProps('- a\n- b\n')).toEqual({ ok: true, props: {} });
  });
  it('sets, replaces and removes a property, keeping the others in order', () => {
    expect(setProp('title: A\nstatus: Draft\n', 'status', 'Done')).toBe('title: A\nstatus: Done');
    expect(setProp('title: A', 'icon', 'book')).toBe('title: A\nicon: book');
    expect(removeProp('title: A\nicon: book', 'icon')).toBe('title: A');
  });
  it('adds and removes tags without duplicates', () => {
    expect(addTag('title: A', 'x')).toBe('title: A\ntags:\n  - x');
    expect(addTag('tags: [x]', 'x')).toBe('tags:\n  - x');
    expect(removeTag('tags:\n  - x\n  - z', 'x')).toBe('tags:\n  - z');
    expect(removeTag('tags:\n  - x', 'x')).toBe('{}'.replace('{}', ''));
  });
  it('lists the documented statuses and 16 category colours', () => {
    expect(STATUSES).toEqual(['Not started', 'In progress', 'Active', 'Done', 'Blocked', 'Paused', 'Draft', 'Archived', 'Open', 'Closed', 'Dropped']);
    expect(CATEGORY_COLOURS).toEqual(['Red', 'Orange', 'Amber', 'Yellow', 'Lime', 'Green', 'Teal', 'Cyan', 'Sky', 'Blue', 'Indigo', 'Purple', 'Pink', 'Rose', 'Slate', 'Gray']);
  });
  it('truncates description previews at 60 characters', () => {
    expect(previewText('a'.repeat(70))).toBe('a'.repeat(60) + '…');
    expect(previewText('short')).toBe('short');
  });
});

describe('link groups for the Links tab', () => {
  const md = '[[a]] [[a]] [[b#Sec]] [t](./c.md)\n';
  it('counts repeated links', () => {
    expect(outgoingLinks(md).map((l) => [l.target, l.count])).toEqual([['a', 2], ['b', 1], ['c.md', 1]]);
  });
  it('lists broken links against the known notes', () => {
    expect(brokenLinks(md, ['a', 'c']).map((l) => l.target)).toEqual(['b']);
  });
});
