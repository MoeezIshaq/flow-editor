import { openDocument } from '../src/core/document';
import { resolveMediaDir, safeFileName } from '../src/core/media';

describe('media location', () => {
  const doc = '/ws/notes/plan.md';
  it('sameNameFolder: <doc dir>/<doc name>/<mediaPath>? uses a folder named after the doc', () => {
    expect(resolveMediaDir({ mode: 'sameNameFolder', docPath: doc, workspace: '/ws', mediaPath: 'media' })).toBe('/ws/notes/plan');
  });
  it('relativeToDocument', () => {
    expect(resolveMediaDir({ mode: 'relativeToDocument', docPath: doc, workspace: '/ws', mediaPath: 'media' })).toBe('/ws/notes/media');
  });
  it('workspaceFolder', () => {
    expect(resolveMediaDir({ mode: 'workspaceFolder', docPath: doc, workspace: '/ws', mediaPath: 'media' })).toBe('/ws/media');
  });
  it('makes file names space-safe', () => {
    expect(safeFileName('My Screen Shot (1).png')).toBe('My-Screen-Shot-1.png');
  });
});

describe('images in markdown', () => {
  it('keeps an image with spaces in its path working after the block is edited', () => {
    const s = openDocument('![alt](<my pic.png>)\n\ntext\n');
    let from = 0;
    s.editor.state.doc.descendants((n, p) => { if (n.type.name === 'image') from = p; });
    s.editor.commands.updateAttributes('image', { alt: 'new alt' });
    expect(s.serialize()).toBe('![new alt](<my pic.png>)\n\ntext\n');
  });
  it('writes width as an html img tag when resized', () => {
    const s = openDocument('![a](x.png)\n');
    s.editor.commands.updateAttributes('image', { width: 400 });
    expect(s.serialize()).toBe('<img src="x.png" alt="a" width="400" />\n');
  });
  it('reads an html img with width back as an image', () => {
    const s = openDocument('<img src="x.png" alt="a" width="400" />\n');
    let attrs: any;
    s.editor.state.doc.descendants((n) => { if (n.type.name === 'image') attrs = n.attrs; });
    expect(attrs).toMatchObject({ src: 'x.png', alt: 'a', width: 400 });
  });
});

describe('image display resolution', () => {
  it('shows relative images via the resolver but saves the original path', () => {
    const s = openDocument('![a](img/x.png)\n\ntext\n', undefined, { resolveImageSrc: (src) => `vscode-webview://base/${src}` });
    expect(s.editor.getHTML()).toContain('src="vscode-webview://base/img/x.png"');
    expect(s.serialize()).toBe('![a](img/x.png)\n\ntext\n');
    s.editor.commands.insertContentAt(s.editor.state.doc.content.size, { type: 'paragraph', content: [{ type: 'text', text: 'more' }] });
    expect(s.serialize()).toContain('![a](img/x.png)');
  });
  it('leaves absolute urls alone', () => {
    const s = openDocument('![a](https://e.com/x.png)\n', undefined, { resolveImageSrc: (src) => (/^[a-z]+:/.test(src) ? src : 'X' + src) });
    expect(s.editor.getHTML()).toContain('src="https://e.com/x.png"');
  });
});
