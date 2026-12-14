import { splitSlides } from '../src/core/presentation';

describe('splitSlides', () => {
  const md = '# Title\n\nIntro\n\n---\n\n## One\n\ntext\n\n```\n---\n```\n\n---\n\n# Two\n';
  it('splits on horizontal rules and ignores rules inside code', () => {
    expect(splitSlides(md, 'hr')).toEqual(['# Title\n\nIntro', '## One\n\ntext\n\n```\n---\n```', '# Two']);
  });
  it('splits before each h1', () => {
    expect(splitSlides('# A\n\na\n\n## sub\n\n# B\n\nb\n', 'h1')).toEqual(['# A\n\na\n\n## sub', '# B\n\nb']);
  });
  it('splits before h1 and h2', () => {
    expect(splitSlides('# A\n\n## B\n\nb\n', 'h12')).toEqual(['# A', '## B\n\nb']);
  });
  it('none keeps one slide and skips frontmatter', () => {
    expect(splitSlides('---\nt: 1\n---\n\n# A\n', 'none')).toEqual(['# A']);
  });
  it('drops empty slides', () => {
    expect(splitSlides('a\n\n---\n\n---\n\nb\n', 'hr')).toEqual(['a', 'b']);
  });
});
