import { misspellings } from '../src/core/spell';

const dict = new Set(['hello', 'world', 'the', 'quick', 'brown', 'fox', 'it', 's', "don't"]);
const ok = (w: string) => dict.has(w.toLowerCase());
const bad = (t: string, user: string[] = []) => misspellings(t, ok, new Set(user)).map((m) => m.word);

describe('spell check rules', () => {
  it('flags unknown words with offsets', () => {
    expect(misspellings('hello wrold', ok)).toEqual([{ word: 'wrold', from: 6, to: 11 }]);
  });
  it('ignores camelCase, words with digits, ALL-CAPS and single letters', () => {
    expect(bad('fooBar abc123 HTTP x hello')).toEqual([]);
  });
  it('ignores URLs and emails', () => {
    expect(bad('see https://exmple.com/pth and me@exmple.com now')).toEqual(['see', 'and', 'now']);
  });
  it('honours the user dictionary case-insensitively', () => {
    expect(bad('Kubernetes hello', ['kubernetes'])).toEqual([]);
  });
  it('keeps apostrophes inside words', () => {
    expect(bad("don't wont")).toEqual(['wont']);
  });
  it('uses a first-capital word if the lowercase form is known', () => {
    expect(bad('Hello World')).toEqual([]);
  });
});
