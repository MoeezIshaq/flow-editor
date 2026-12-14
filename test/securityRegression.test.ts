import { openDocument } from '../src/core/document';
import { renderHtml, htmlDocument } from '../src/core/export/htmlRenderer';
import { rewriteLinksForRename } from '../src/core/vault/linkGuardian';
import { parseNote } from '../src/core/vault/parseNote';
import { SETTINGS } from '../src/shared/settingsRegistry';

const html = (md: string) => renderHtml(openDocument(md).editor.getJSON() as any);

describe('export is safe', () => {
  it('drops script, iframe and other active raw html', () => {
    const out = html('a <script>alert(1)</script> b <iframe src="file:///etc/passwd"></iframe> c\n');
    expect(out).not.toMatch(/<script|<iframe/i);
  });
  it('keeps harmless inline tags', () => {
    expect(html('Press <kbd>Ctrl</kbd> x<sup>2</sup>\n')).toContain('<kbd>Ctrl</kbd>');
  });
  it('neutralises javascript: links and file-card paths', () => {
    expect(html('[x](javascript:alert(1))\n')).not.toMatch(/href="javascript:/i);
    expect(html('![x](javascript:alert1.html)\n')).not.toMatch(/href="javascript:/i);
  });
  it('allows http, https, mailto and relative links', () => {
    for (const u of ['https://e.com', 'http://e.com', 'mailto:a@b.c', './x.md', '#top']) expect(html(`[t](${u})\n`)).toContain(`href="${u}"`);
  });
  it('standalone documents forbid scripts via CSP and can set a base for relative images', () => {
    const d = htmlDocument('t', '<p>x</p>', 'file:///docs/');
    expect(d).toContain("script-src 'none'");
    expect(d).toContain('<base href="file:///docs/">');
  });
});

describe('executable path settings cannot come from a workspace', () => {
  it('are machine scoped', () => {
    for (const k of ['chromePath', 'tools.d2Path', 'tools.dotPath', 'tools.markitdownPath'] as const) expect((SETTINGS as any)[k].scope).toBe('machine');
  });
});

describe('link guardian keeps encoded paths valid', () => {
  it('re-encodes spaces when rewriting after a move', () => {
    const out = rewriteLinksForRename('[a](my%20note.md)\n', { doc: 'x/doc.md', from: 'x/my note.md', to: 'y/my note.md' });
    expect(out).toBe('[a](../y/my%20note.md)\n');
  });
  it('indexes links that carry a title', () => {
    expect(parseNote('a.md', '[t](b.md "Title")\n').links.map((l) => l.target)).toEqual(['b.md']);
  });
  it('reads frontmatter from CRLF files', () => {
    expect(parseNote('a.md', '---\r\ntitle: X\r\ntags: [t]\r\n---\r\n\r\nbody\r\n').tags.has('t')).toBe(true);
  });
});

describe('html img attributes', () => {
  it('reads single quotes and ignores look-alike attributes', () => {
    const s = openDocument("<img data-src='no.png' src='a.png' alt='x' width=50>\n");
    let a: any;
    s.editor.state.doc.descendants((n) => { if (n.type.name === 'image') a = n.attrs; });
    expect(a).toMatchObject({ src: 'a.png', alt: 'x', width: 50 });
  });
  it('escapes quotes in alt when writing a resized image', () => {
    const s = openDocument('![say "hi"](a.png)\n');
    s.editor.commands.updateAttributes('image', { width: 10 });
    expect(s.serialize()).toContain('alt="say &quot;hi&quot;"');
  });
});
