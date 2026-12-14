import { suggestNotes, wikilinkQueryBefore } from '../src/core/vault/suggest';

describe('wikilink suggestions', () => {
  const names = ['Project plan', 'plan-b', 'Meeting notes', 'Planning/Q3'];
  it('ranks prefix matches before substring matches, case-insensitively', () => {
    expect(suggestNotes(names, 'plan')).toEqual(['plan-b', 'Planning/Q3', 'Project plan']);
  });
  it('returns the first few names for an empty query', () => {
    expect(suggestNotes(names, '', 2)).toEqual(['Meeting notes', 'plan-b']);
  });
  it('returns nothing when no name matches', () => {
    expect(suggestNotes(names, 'zzz')).toEqual([]);
  });
  it('detects an open [[ before the cursor and returns its query', () => {
    expect(wikilinkQueryBefore('see [[pla')).toBe('pla');
    expect(wikilinkQueryBefore('see [[done]] and [[')).toBe('');
    expect(wikilinkQueryBefore('see [[done]] x')).toBeNull();
    expect(wikilinkQueryBefore('[[a|b')).toBeNull();
  });
});
