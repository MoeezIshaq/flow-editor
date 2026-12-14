import { openDocument } from '../src/core/document';

describe('save fidelity: zero-edit identity', () => {
  it('returns untouched markdown byte-for-byte, keeping the author style', () => {
    const md = [
      '---',
      'title: Hi',
      '---',
      '',
      'Setext heading',
      '==============',
      '',
      'Some _emphasis_ and snake_case and AT&T.',
      '',
      '* star bullet',
      '* another',
      '',
      '~~~js',
      'const a = 1;',
      '~~~',
      '',
    ].join('\n');
    expect(openDocument(md).serialize()).toBe(md);
  });
});

describe('save fidelity: minimal diff', () => {
  const md = 'Intro with _style_.\n\n* keep\n* me\n\nSecond paragraph here.\n';

  it('rewrites only the block that was edited', () => {
    const s = openDocument(md);
    let pos = 0;
    s.editor.state.doc.descendants((node, p) => {
      if (node.isText && node.text!.includes('Second')) pos = p + node.text!.indexOf('Second');
      return true;
    });
    s.editor.commands.insertContentAt({ from: pos, to: pos + 'Second'.length }, 'Third');
    expect(s.serialize()).toBe('Intro with _style_.\n\n* keep\n* me\n\nThird paragraph here.\n');
  });
});

describe('save fidelity: identity corpus', () => {
  const corpus: Record<string, string> = {
    crlf: 'Line one\r\n\r\n* item\r\n* item2\r\n',
    table: '| a | b |\n|---|:-:|\n| 1 | 2 |\n\nAfter.\n',
    taskList: '- [x] done\n- [ ] todo\n',
    html: '<div>raw</div>\n\nText <kbd>Ctrl</kbd> here.\n',
    footnote: 'Text[^1].\n\n[^1]: Note.\n',
    charRefs: 'AT&amp;T &copy; &#169; a < b [x] 2 * 3\n',
    blankRuns: 'one\n\n\n\ntwo\n',
    hardBreaks: 'a\\\nb  \nc\n',
    noTrailingNewline: 'just text',
    nestedQuote: '> quote\n>\n> * a\n',
  };
  for (const [name, md] of Object.entries(corpus)) {
    it(`keeps ${name} byte-identical`, () => {
      expect(openDocument(md).serialize()).toBe(md);
    });
  }
});
