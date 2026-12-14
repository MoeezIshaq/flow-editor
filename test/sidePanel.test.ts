import { formatUpdated, infoLine, reviewCommentsIn, outgoingLinks, issuesFor } from '../src/core/panelData';

describe('info line', () => {
  it('formats the updated stamp like "December 14, 2026 at 10:35 AM"', () => {
    expect(formatUpdated(new Date(2026, 11, 14, 10, 35).getTime())).toBe('December 14, 2026 at 10:35 AM');
    expect(formatUpdated(new Date(2026, 0, 3, 0, 5).getTime())).toBe('January 3, 2026 at 12:05 AM');
    expect(formatUpdated(new Date(2026, 5, 9, 15, 0).getTime())).toBe('June 9, 2026 at 3:00 PM');
  });
  it('joins stamp, words and reading time', () => {
    const t = new Date(2026, 11, 14, 10, 35).getTime();
    expect(infoLine(t, { words: 4491, characters: 0, readingMinutes: 23 })).toBe('Updated: December 14, 2026 at 10:35 AM • 4491 words • 23 min read');
  });
  it('omits the stamp when unknown', () => {
    expect(infoLine(undefined, { words: 3, characters: 0, readingMinutes: 1 })).toBe('3 words • 1 min read');
  });
});

describe('panel data', () => {
  const md = 'Intro %%fix this%% and [[note]] and [t](./b.md#h) and [x](https://e.com).\n\n```\n%%no%% [[no]]\n```\n\n[[ghost]]\n';
  it('lists review comments with lines, skipping code', () => {
    expect(reviewCommentsIn(md)).toEqual([{ line: 0, text: 'fix this' }]);
  });
  it('lists outgoing links, deduplicated, skipping urls and code', () => {
    expect(outgoingLinks(md).map((l) => l.target)).toEqual(['note', 'b.md', 'ghost']);
  });
  it('reports lint issues and unresolved wikilinks', () => {
    const issues = issuesFor('> [!NOPE]\n> x\n\n[[ghost]] [[note]]\n', ['note']);
    expect(issues.map((i) => i.message)).toEqual([expect.stringMatching(/unknown alert/i), expect.stringMatching(/ghost/)]);
  });
});
