/** @jest-environment node */
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, readFileSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { createTools } from '../src/mcp/tools';
import { removeHardLineBreaks } from '../src/core/textOps';
import { writeWorkbook, readWorkbook } from '../src/core/editors/xlsx';
import { detectHeadingRenames } from '../src/core/vault/linkGuardian';
import { vegaLiteToSvg } from '../src/core/editors/vega';
import { resolveLinkTarget } from '../src/core/links';

function vault() {
  const outside = mkdtempSync(join(tmpdir(), 'out-'));
  writeFileSync(join(outside, 'secret.md'), 'SECRET\n');
  const root = mkdtempSync(join(tmpdir(), 'vault-'));
  const store = mkdtempSync(join(tmpdir(), 'store-'));
  writeFileSync(join(store, 'graph.json'), JSON.stringify({ version: 1, meta: {}, documents: {}, tagIndex: {}, orphans: [], brokenLinks: [], ambiguousLinks: [] }));
  writeFileSync(join(store, 'search.json'), JSON.stringify({ version: 1, documents: {} }));
  symlinkSync(join(outside, 'secret.md'), join(root, 'link.md'));
  symlinkSync(outside, join(root, 'ext'));
  writeFileSync(join(root, '..notes.md'), 'dots\n');
  return { root, outside, tools: createTools({ root, storeDir: store }) };
}

describe('mcp: symlinks cannot escape the vault', () => {
  it('refuses to read through a symlinked file or folder', async () => {
    const { tools } = vault();
    await expect(tools.flow_get_doc({ path: 'link.md' })).rejects.toThrow(/outside/i);
    await expect(tools.flow_get_doc({ path: 'ext/secret.md' })).rejects.toThrow(/outside/i);
  });
  it('refuses to create files through a symlinked folder', async () => {
    const { tools, outside } = vault();
    await expect(tools.flow_create_note({ path: 'ext/x.md', title: 'x' })).rejects.toThrow(/outside/i);
    expect(existsSync(join(outside, 'x.md'))).toBe(false);
  });
  it('allows legitimate names that start with two dots', async () => {
    const { tools } = vault();
    expect((await tools.flow_get_doc({ path: '..notes.md' })).content).toBe('dots\n');
  });
});

describe('mcp: update_frontmatter edge cases', () => {
  const run = async (initial: string) => {
    const { tools, root } = vault();
    writeFileSync(join(root, 'n.md'), initial);
    await tools.flow_update_frontmatter({ path: 'n.md', set: { a: 1 }, add_tags: ['t'] });
    return readFileSync(join(root, 'n.md'), 'utf8');
  };
  it('handles CRLF without stacking a second block', async () => {
    const out = await run('---\r\ntitle: X\r\n---\r\n\r\nbody\r\n');
    expect(out.match(/^---$/gm)!.length).toBe(2);
    expect(out).toContain('title: X');
    expect(out).toContain('body');
  });
  it('handles an empty block', async () => {
    const out = await run('---\n---\nbody\n');
    expect(out.match(/^---$/gm)!.length).toBe(2);
  });
  it('handles non-object yaml by replacing it with properties', async () => {
    const out = await run('---\n- just\n- a list\n---\nbody\n');
    expect(out).toContain('a: 1');
    expect(out).toContain('body');
  });
});

describe('removeHardLineBreaks leaves structure alone', () => {
  it('keeps frontmatter, setext headings, definitions and CRLF', () => {
    const md = '---\ntitle: x\ntags: a\n---\n\nTitle\n=====\n\nwrapped\nline\n\n[^1]: note\n[^2]: other\n';
    expect(removeHardLineBreaks(md)).toBe('---\ntitle: x\ntags: a\n---\n\nTitle\n=====\n\nwrapped line\n\n[^1]: note\n[^2]: other\n');
    expect(removeHardLineBreaks('a\r\nb\r\n')).toBe('a b\r\n');
  });
  it('keeps indented code and math blocks', () => {
    expect(removeHardLineBreaks('para\n\n    code a\n    code b\n\n$$\nx\ny\n$$\n')).toBe('para\n\n    code a\n    code b\n\n$$\nx\ny\n$$\n');
  });
});

describe('xlsx keeps identifiers intact', () => {
  it('does not turn leading-zero or very long digit strings into numbers', async () => {
    const back = await readWorkbook(await writeWorkbook([{ name: 'S', rows: [['007', '12345678901234567890', '0.5', '0', '-3']] }]));
    expect(back[0].rows[0]).toEqual(['007', '12345678901234567890', '0.5', '0', '-3']);
    const ExcelJS = require('exceljs');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await writeWorkbook([{ name: 'S', rows: [['007', '0.5', '12345678901234567890']] }])));
    const ws = wb.getWorksheet('S');
    expect(ws.getCell('A1').value).toBe('007');
    expect(ws.getCell('B1').value).toBe(0.5);
    expect(ws.getCell('C1').value).toBe('12345678901234567890');
  });
});

describe('heading renames', () => {
  const h = (...t: string[]) => t.map((text) => ({ text, slug: text.toLowerCase() }));
  it('ignores swapped headings', () => {
    expect(detectHeadingRenames(h('a', 'b'), h('b', 'a'))).toEqual([]);
  });
});

describe('vega-lite refuses every remote reference', () => {
  it('catches image marks with a url value object', async () => {
    const r = await vegaLiteToSvg(JSON.stringify({ data: { values: [{ a: 1 }] }, mark: 'image', encoding: { x: { field: 'a', type: 'quantitative' }, url: { value: 'https://tracker.example/x.png' } } }));
    expect(r).toMatchObject({ ok: false });
  });
  it('catches protocol-relative urls anywhere', async () => {
    expect(await vegaLiteToSvg(JSON.stringify({ data: { values: [] }, mark: { type: 'image', url: '//t.example/x.png' } }))).toMatchObject({ ok: false });
  });
});

describe('links with a bare percent sign', () => {
  it('do not throw', () => {
    expect(() => resolveLinkTarget('100%.md', 'a.md', ['100%.md'])).not.toThrow();
    expect(() => resolveLinkTarget('#50%', 'a.md', [])).not.toThrow();
    expect(resolveLinkTarget('#50%', 'a.md', [])).toEqual({ kind: 'anchor', heading: '50%' });
  });
});
