import { openDocument } from '../src/core/document';

const append = (s: ReturnType<typeof openDocument>, text: string) => {
  s.editor.commands.insertContentAt(s.editor.state.doc.content.size, { type: 'paragraph', content: [{ type: 'text', text }] });
};
const prepend = (s: ReturnType<typeof openDocument>, text: string) => {
  s.editor.commands.insertContentAt(0, { type: 'paragraph', content: [{ type: 'text', text }] });
};

describe('review regressions', () => {
  it('appending after a last block with no trailing newline does not glue text', () => {
    const s = openDocument('# A\n\nlast');
    append(s, 'new');
    expect(s.serialize()).toBe('# A\n\nlast\n\nnew');
  });

  it('inserting a block at the top leaves every later block byte-identical', () => {
    const rest = 'Some _emph_ text.\n\n* one\n* two\n\n~~~js\nx\n~~~\n';
    const s = openDocument(rest);
    prepend(s, 'Intro');
    expect(s.serialize()).toBe('Intro\n\n' + rest);
  });

  it('deleting a block leaves later blocks byte-identical', () => {
    const s = openDocument('first\n\n* a\n* b\n\n__bold__ end\n');
    s.editor.commands.deleteRange({ from: 0, to: s.editor.state.doc.firstChild!.nodeSize });
    expect(s.serialize()).toBe('* a\n* b\n\n__bold__ end\n');
  });

  it('a reference-definition footer does not force a full rewrite on edit', () => {
    const md = 'Text with * odd bullets below.\n\n* keep\n* me\n\nSee [one][1].\n\n[1]: http://example.com\n';
    const s = openDocument(md);
    let pos = 0;
    s.editor.state.doc.descendants((n, p) => { if (n.isText && n.text!.startsWith('Text with')) pos = p + 5; });
    s.editor.commands.insertContentAt({ from: pos, to: pos + 4 }, 'with!');
    expect(s.serialize()).toContain('* keep\n* me\n');
  });

  it('leading blank lines do not break the source map', () => {
    const s = openDocument('\n\nHello\n\n* a\n* b\n');
    s.editor.commands.insertContentAt(2, '!');
    expect(s.serialize()).toContain('* a\n* b\n');
  });
});
