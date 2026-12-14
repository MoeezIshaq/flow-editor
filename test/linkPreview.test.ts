import { openDocument } from '../src/core/document';
import { unlinkAt } from '../src/core/unlink';
import { previewSnippet, previewKind } from '../src/core/preview';
import { route, HostContext } from '../src/host/messageRouter';

const posOf = (s: ReturnType<typeof openDocument>, pred: (n: any) => boolean) => {
  let pos = -1;
  s.editor.state.doc.descendants((n, p) => { if (pos < 0 && pred(n)) pos = p; });
  return pos;
};

describe('unlink', () => {
  it('turns a markdown link back into its plain text', () => {
    const s = openDocument('See [the plan](./plan.md) now.\n');
    unlinkAt(s.editor, posOf(s, (n) => n.isText && n.marks.some((m: any) => m.type.name === 'link')) + 1);
    expect(s.serialize()).toBe('See the plan now.\n');
  });
  it('turns a wikilink into its label, or its target when it has none', () => {
    const a = openDocument('x [[doc|Label]] y\n');
    unlinkAt(a.editor, posOf(a, (n) => n.type.name === 'wikilink'));
    expect(a.serialize()).toBe('x Label y\n');
    const b = openDocument('x [[doc]] y\n');
    unlinkAt(b.editor, posOf(b, (n) => n.type.name === 'wikilink'));
    expect(b.serialize()).toBe('x doc y\n');
  });
  it('does nothing where there is no link', () => {
    const s = openDocument('plain text\n');
    expect(unlinkAt(s.editor, 2)).toBe(false);
    expect(s.serialize()).toBe('plain text\n');
  });
});

describe('preview snippets', () => {
  it('keeps short files whole', () => {
    expect(previewSnippet('a\nb\n', 10)).toEqual({ text: 'a\nb', truncated: false });
  });
  it('truncates by lines and marks it', () => {
    expect(previewSnippet('1\n2\n3\n4\n', 2)).toEqual({ text: '1\n2', truncated: true });
  });
  it('truncates by characters', () => {
    const r = previewSnippet('x'.repeat(5000), 50, 100);
    expect(r.text.length).toBe(100);
    expect(r.truncated).toBe(true);
  });
  it('classifies files by extension', () => {
    expect(previewKind('notes/a.md')).toBe('markdown');
    expect(previewKind('src/a.ts')).toBe('code');
    expect(previewKind('data.xlsx')).toBe('other');
    expect(previewKind('img.png')).toBe('other');
  });
});

describe('router: preview and open as text', () => {
  it('delegates both to the host', async () => {
    const calls: string[] = [];
    const c = { getText: () => '', replaceText() {}, postUpdate() {}, exportDocument: async () => {}, openLink: async () => {}, saveImage: async () => {}, runCommand: async () => {},
      previewLink: async (t: string) => void calls.push('preview:' + t), stats: () => {}, createFile: async () => {}, renderDiagram: async () => {}, sheetData: async () => {}, openAsText: async (t: string) => void calls.push('text:' + t) } as unknown as HostContext;
    await route({ type: 'PREVIEW_REQUEST', target: './a.ts' }, c);
    await route({ type: 'OPEN_AS_TEXT', target: './a.ts' }, c);
    expect(calls).toEqual(['preview:./a.ts', 'text:./a.ts']);
  });
});
