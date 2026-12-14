import { openDocument } from '../src/core/document';
import { resolveLinkTarget } from '../src/core/links';
import { route, HostContext } from '../src/host/messageRouter';

const find = (md: string, type: string) => {
  const hits: any[] = [];
  openDocument(md).editor.state.doc.descendants((n) => { if (n.type.name === type) hits.push(n); });
  return hits;
};

describe('spreadsheet fence', () => {
  const md = '```spreadsheet\npath: data/sales.xlsx\nname: Sales\n```\n';
  it('parses path and name', () => {
    expect(find(md, 'fileCard')[0].attrs).toMatchObject({ path: 'data/sales.xlsx', name: 'Sales' });
  });
  it('round-trips as a fence after an edit elsewhere', () => {
    const s = openDocument(md);
    s.editor.commands.insertContentAt(s.editor.state.doc.content.size, { type: 'paragraph', content: [{ type: 'text', text: 'x' }] });
    expect(s.serialize()).toBe(md + '\nx\n');
  });
  it('re-serializes a changed card back to the fence form', () => {
    const s = openDocument(md);
    s.editor.state.doc.descendants((n, pos) => { if (n.type.name === 'fileCard') s.editor.view.dispatch(s.editor.state.tr.setNodeMarkup(pos, undefined, { ...n.attrs, name: 'New' })); });
    expect(s.serialize()).toBe('```spreadsheet\npath: data/sales.xlsx\nname: New\n```\n');
  });
});

describe('link targets', () => {
  const all = ['notes/a.md', 'notes/sub/b.md'];
  it('classifies urls, anchors, wikilinks and files', () => {
    expect(resolveLinkTarget('https://e.com', 'notes/a.md', all)).toEqual({ kind: 'url', url: 'https://e.com' });
    expect(resolveLinkTarget('./sub/b.md#h', 'notes/a.md', all)).toEqual({ kind: 'file', path: 'notes/sub/b.md', heading: 'h' });
    expect(resolveLinkTarget('[[b]]', 'notes/a.md', all)).toEqual({ kind: 'file', path: 'notes/sub/b.md' });
    expect(resolveLinkTarget('#top', 'notes/a.md', all)).toEqual({ kind: 'anchor', heading: 'top' });
    expect(resolveLinkTarget('missing.md', 'notes/a.md', all)).toEqual({ kind: 'missing', target: 'missing.md' });
  });
  it('refuses javascript: and other schemes', () => {
    expect(resolveLinkTarget('javascript:alert(1)', 'a.md', [])).toEqual({ kind: 'blocked' });
  });
});

describe('router OPEN_LINK', () => {
  it('delegates to the host', async () => {
    const calls: string[] = [];
    const c: HostContext = { getText: () => '', replaceText() {}, postUpdate() {}, exportDocument: async () => {}, openLink: async (t: string) => void calls.push(t), saveImage: async () => {}, runCommand: async () => {}, previewLink: async () => {}, stats: () => {}, createFile: async () => {}, renderDiagram: async () => {}, sheetData: async () => {}, openAsText: async () => {} } as any;
    await route({ type: 'OPEN_LINK', target: './x.md' }, c);
    expect(calls).toEqual(['./x.md']);
  });
});
