import { detectHeadingRenames } from '../src/core/vault/linkGuardian';

const h = (...t: string[]) => t.map((text) => ({ text, slug: text.toLowerCase().replace(/[^\w\s-]/g, '').replace(/\s+/g, '-') }));

describe('heading rename detection', () => {
  it('finds a single renamed heading at the same position', () => {
    expect(detectHeadingRenames(h('Intro', 'Old Name', 'End'), h('Intro', 'New Name', 'End'))).toEqual([{ oldSlug: 'old-name', newText: 'New Name' }]);
  });
  it('ignores added or removed headings (positions are ambiguous)', () => {
    expect(detectHeadingRenames(h('A', 'B'), h('A', 'B', 'C'))).toEqual([]);
    expect(detectHeadingRenames(h('A', 'B'), h('A'))).toEqual([]);
  });
  it('ignores unchanged headings and slug-equal edits', () => {
    expect(detectHeadingRenames(h('A', 'B'), h('A', 'B'))).toEqual([]);
    expect(detectHeadingRenames(h('Hello World'), h('Hello  World'))).toEqual([]);
  });
  it('reports several renames at once', () => {
    expect(detectHeadingRenames(h('A', 'B'), h('A2', 'B2')).length).toBe(2);
  });
});
