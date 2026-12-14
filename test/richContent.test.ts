import { openDocument } from '../src/core/document';
import { documentStats } from '../src/core/stats';
import { outline } from '../src/core/outline';
import { csvToMarkdownTable, tabularToMarkdown } from '../src/core/paste';

function replaceText(s: ReturnType<typeof openDocument>, from: string, to: string) {
  let pos = -1;
  s.editor.state.doc.descendants((n, p) => {
    if (n.isText && pos < 0 && n.text!.includes(from)) pos = p + n.text!.indexOf(from);
  });
  s.editor.commands.insertContentAt({ from: pos, to: pos + from.length }, to);
}

describe('frontmatter and comments survive edits elsewhere', () => {
  it('keeps YAML frontmatter exactly, including the blank lines after it', () => {
    const md = '---\ntitle: Hi\ntags: [a, b]\n---\n\n\nBody text.\n';
    const s = openDocument(md);
    replaceText(s, 'Body', 'Main');
    expect(s.serialize()).toBe('---\ntitle: Hi\ntags: [a, b]\n---\n\n\nMain text.\n');
  });
  it('exposes frontmatter as a node so the UI can edit it', () => {
    const s = openDocument('---\ntitle: Hi\n---\n\nText\n');
    expect(s.editor.state.doc.firstChild!.type.name).toBe('frontmatter');
  });
  it('keeps HTML comments verbatim after an edit', () => {
    const md = 'Keep <!-- a note --> this.\n\n<!-- block note -->\n\nChange me.\n';
    const s = openDocument(md);
    replaceText(s, 'Change', 'Changed');
    expect(s.serialize()).toBe('Keep <!-- a note --> this.\n\n<!-- block note -->\n\nChanged me.\n');
  });
});

describe('document stats', () => {
  it('counts words, chars and reading time ignoring code and frontmatter', () => {
    const md = '---\na: 1\n---\n\nOne two three.\n\n```\nignored code here\n```\n';
    expect(documentStats(md)).toEqual({ words: 3, characters: 14, readingMinutes: 1 });
  });
});

describe('outline', () => {
  it('lists headings with level and line, skipping fenced code', () => {
    const md = '# A\n\ntext\n\n```\n# not heading\n```\n\n## B\n';
    expect(outline(md, 3)).toEqual([
      { level: 1, text: 'A', line: 0 },
      { level: 2, text: 'B', line: 8 },
    ]);
  });
  it('respects max depth', () => {
    expect(outline('# A\n### C\n', 2)).toEqual([{ level: 1, text: 'A', line: 0 }]);
  });
});

describe('paste conversions', () => {
  it('turns CSV into a GFM table', () => {
    expect(csvToMarkdownTable('a,b\n1,"x,y"\n')).toBe('| a | b |\n| --- | --- |\n| 1 | x,y |\n');
  });
});

describe('inline html survives when its own block is edited', () => {
  it('keeps an inline comment', () => {
    const s = openDocument('Keep <!-- a note --> this word.\n');
    replaceText(s, 'word', 'term');
    expect(s.serialize()).toBe('Keep <!-- a note --> this term.\n');
  });
  it('keeps unknown inline tags verbatim', () => {
    const s = openDocument('Press <kbd>Ctrl</kbd> now.\n');
    replaceText(s, 'now', 'later');
    expect(s.serialize()).toBe('Press <kbd>Ctrl</kbd> later.\n');
  });
  it('keeps a block html comment when the comment is the edited block', () => {
    const s = openDocument('<!-- one -->\n\ntext\n');
    replaceText(s, 'text', 'more');
    expect(s.serialize()).toBe('<!-- one -->\n\nmore\n');
  });
});

describe('tabular paste detection', () => {
  it('converts tab-separated clipboard text', () => {
    expect(tabularToMarkdown('a\tb\n1\t2\n')).toBe('| a | b |\n| --- | --- |\n| 1 | 2 |\n');
  });
  it('converts consistent comma rows', () => {
    expect(tabularToMarkdown('a,b\n1,2')).toBe('| a | b |\n| --- | --- |\n| 1 | 2 |\n');
  });
  it('ignores prose, single lines and ragged rows', () => {
    expect(tabularToMarkdown('just a sentence, with a comma')).toBeNull();
    expect(tabularToMarkdown('a,b\n1,2,3')).toBeNull();
  });
});
