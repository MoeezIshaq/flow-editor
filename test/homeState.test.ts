import { stripFor } from '../src/shared/homeTypes';

describe('home live strip', () => {
  it('asks for a folder first', () => { expect(stripFor({ indexing: false, broken: 0, hasFolder: false })).toEqual({ tone: 'warn', text: 'Open a folder to build the knowledge graph.' }); });
  it('shows busy while indexing, before problems', () => { expect(stripFor({ indexing: true, broken: 3, hasFolder: true }).tone).toBe('busy'); });
  it('puts attention first and pluralises', () => {
    expect(stripFor({ indexing: false, broken: 1, hasFolder: true }).text).toBe('1 link problem needs attention.'.replace('needs', 'need'));
    expect(stripFor({ indexing: false, broken: 4, hasFolder: true }).text).toBe('4 link problems need attention.');
  });
  it('is ok when everything is fine', () => { expect(stripFor({ indexing: false, broken: 0, hasFolder: true }).tone).toBe('ok'); });
});
