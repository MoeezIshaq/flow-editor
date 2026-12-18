import { parseTable, serializeTable } from '../src/core/editors/sheet';
import { embedScene, extractScene } from '../src/core/editors/excalidrawSvg';
import { htmlOutline } from '../src/core/editors/htmlOutline';
import { runTool } from '../src/core/editors/externalTool';

describe('sheet model (csv/tsv)', () => {
  it('round-trips csv with quoted commas, quotes and newlines', () => {
    const csv = 'a,b\n"x,y","he said ""hi"""\n"multi\nline",3\n';
    expect(serializeTable(parseTable(csv, ','), ',')).toBe(csv);
  });
  it('parses tsv', () => {
    expect(parseTable('a\tb\n1\t2\n', '\t')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('keeps ragged rows and an empty trailing cell', () => {
    expect(parseTable('a,b,\n1\n', ',')).toEqual([['a', 'b', ''], ['1']]);
  });
});

describe('excalidraw svg embedding', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>';
  it('embeds scene json so the svg stays editable and still renders', () => {
    const out = embedScene(svg, { elements: [{ id: 'a' }], appState: {} });
    expect(out).toContain('<rect/>');
    expect(extractScene(out)).toEqual({ elements: [{ id: 'a' }], appState: {} });
  });
  it('replaces an earlier embedded scene instead of stacking', () => {
    const once = embedScene(svg, { v: 1 });
    const twice = embedScene(once, { v: 2 });
    expect(twice.match(/flow-excalidraw/g)!.length).toBe(2); // one open + one close marker
    expect(extractScene(twice)).toEqual({ v: 2 });
  });
  it('returns null when there is no embedded scene', () => {
    expect(extractScene(svg)).toBeNull();
  });
  it('survives scene text containing comment terminators', () => {
    expect(extractScene(embedScene(svg, { t: '--> <!-- x' }))).toEqual({ t: '--> <!-- x' });
  });
});

describe('html outline', () => {
  it('lists headings and landmarks of an html file', () => {
    const html = '<html><body><h1>Title</h1><p>x</p><h2 id="s">Sub</h2><script>var h1</script><h3>Deep <b>bold</b></h3></body></html>';
    expect(htmlOutline(html)).toEqual([
      { level: 1, text: 'Title', id: null },
      { level: 2, text: 'Sub', id: 's' },
      { level: 3, text: 'Deep bold', id: null },
    ]);
  });
});

describe('external tool runner', () => {
  it('returns stdout on success', async () => {
    const r = await runTool({ exec: async () => ({ stdout: '<svg/>' }), cmd: 'dot', args: ['-Tsvg'], input: 'digraph{}', timeoutMs: 1000, maxBytes: 100 });
    expect(r).toEqual({ ok: true, output: '<svg/>' });
  });
  it('caps output size', async () => {
    const r = await runTool({ exec: async () => ({ stdout: 'x'.repeat(50) }), cmd: 'd2', args: [], input: '', timeoutMs: 1000, maxBytes: 10 });
    expect(r).toMatchObject({ ok: false });
    expect((r as any).error).toMatch(/exceeds/);
  });
  it('explains a missing executable', async () => {
    const e: any = new Error('spawn dot ENOENT');
    e.code = 'ENOENT';
    const r = await runTool({ exec: async () => { throw e; }, cmd: 'dot', args: [], input: '', timeoutMs: 1000, maxBytes: 10 });
    expect((r as any).error).toMatch(/not found|install/i);
  });
  it('reports a timeout', async () => {
    const e: any = new Error('timed out');
    e.killed = true;
    const r = await runTool({ exec: async () => { throw e; }, cmd: 'd2', args: [], input: '', timeoutMs: 20, maxBytes: 10 });
    expect((r as any).error).toMatch(/timed out/i);
  });
});

describe('excalidraw scene in a webview (no Buffer)', () => {
  it('round trips non-ASCII text without Node globals', () => {
    const saved = (globalThis as any).Buffer;
    (globalThis as any).Buffer = undefined;
    try {
      const out = embedScene('<svg xmlns="http://www.w3.org/2000/svg"></svg>', { elements: [{ id: 'a', text: 'Zahlungsabgleich — ü 中文' }] });
      expect(extractScene(out)).toEqual({ elements: [{ id: 'a', text: 'Zahlungsabgleich — ü 中文' }] });
    } finally { (globalThis as any).Buffer = saved; }
  });
});
