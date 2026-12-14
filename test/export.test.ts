import { openDocument } from '../src/core/document';
import { renderHtml, NODE_RENDERERS, MARK_RENDERERS } from '../src/core/export/htmlRenderer';

const html = (md: string) => renderHtml(openDocument(md).editor.getJSON() as any);

describe('html export', () => {
  it('renders core blocks and marks', () => {
    const out = html('# Title\n\nSome **bold** _it_ `code` and [link](https://e.com).\n\n* a\n* b\n');
    expect(out).toContain('<h1>Title</h1>');
    expect(out).toContain('<strong>bold</strong>');
    expect(out).toContain('<em>it</em>');
    expect(out).toContain('<code>code</code>');
    expect(out).toContain('<a href="https://e.com">link</a>');
    expect(out).toContain('<ul><li><p>a</p></li><li><p>b</p></li></ul>');
  });
  it('renders tables, alerts, task lists, code and images', () => {
    const out = html('| a | b |\n|---|---|\n| 1 | 2 |\n\n> [!TIP]\n> Nice\n\n- [x] done\n\n```js\nlet a = 1 < 2;\n```\n\n![alt](x.png)\n');
    expect(out).toContain('<th>');
    expect(out).toContain('<td>');
    expect(out).toContain('class="alert alert-tip"');
    expect(out).toContain('type="checkbox" checked');
    expect(out).toContain('let a = 1 &lt; 2;');
    expect(out).toContain('<img src="x.png" alt="alt"');
  });
  it('renders extended syntax', () => {
    const out = html('A <mark>m</mark> ++u++ [[doc|label]] #tag %%note%% END\n');
    expect(out).toContain('<mark>m</mark>');
    expect(out).toContain('<u>u</u>');
    expect(out).toContain('label');
    expect(out).toContain('#tag');
    expect(out).not.toContain('note'); // review comments never leak into exports
  });
  it('escapes text', () => {
    expect(html('a < b & c\n')).toContain('a &lt; b &amp; c');
  });
  it('excludes frontmatter from exported content', () => {
    expect(html('---\nsecret: x\n---\n\nBody\n')).not.toContain('secret');
  });
  it('parity: every node and mark in the schema has a renderer', () => {
    const { editor } = openDocument('x\n');
    const nodes = Object.keys(editor.schema.nodes).filter((n) => n !== 'text');
    const marks = Object.keys(editor.schema.marks);
    expect(nodes.filter((n) => !(n in NODE_RENDERERS))).toEqual([]);
    expect(marks.filter((m) => !(m in MARK_RENDERERS))).toEqual([]);
  });
  it('fails loudly on an unknown node instead of dropping it', () => {
    expect(() => renderHtml({ type: 'doc', content: [{ type: 'mystery' }] } as any)).toThrow(/mystery/);
  });
});

describe('diagrams in export', () => {
  const md = '```mermaid\ngraph TD; A-->B;\n```\n';
  it('inlines the pre-rendered svg for a mermaid block', () => {
    const out = renderHtml(openDocument(md).editor.getJSON() as any, { diagrams: { 'graph TD; A-->B;': '<svg id="d"></svg>' } });
    expect(out).toContain('<svg id="d"></svg>');
    expect(out).not.toContain('language-mermaid');
  });
  it('falls back to the source when no rendering is available', () => {
    expect(renderHtml(openDocument(md).editor.getJSON() as any)).toContain('language-mermaid');
  });
});
