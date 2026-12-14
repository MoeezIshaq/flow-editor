import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { parseNote } from '../src/core/vault/parseNote';
import { buildGraph } from '../src/core/vault/graph';
import { buildGraphJson, buildSearchJson, atomicWriteJson } from '../src/core/vault/store';
import { createTools } from '../src/mcp/tools';

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'ws-'));
  const store = mkdtempSync(join(tmpdir(), 'store-'));
  const files: Record<string, string> = {
    'a.md': '---\ntags: [alpha]\n---\n# Alpha\n\nSee [[b]] and [[ghost]]. %%fix this%%\n',
    'b.md': '# Bravo\n\nBack [[a]]. Kubernetes pods.\n',
    'c.md': '# Charlie\n\nAlone.\n',
    'd.md': '# Delta\n\n[[b]]\n',
  };
  mkdirSync(join(root, 'sub'));
  for (const [f, t] of Object.entries(files)) writeFileSync(join(root, f), t);
  const notes = Object.entries(files).map(([p, t]) => parseNote(p, t));
  atomicWriteJson(join(store, 'graph.json'), buildGraphJson(notes, buildGraph(notes)));
  atomicWriteJson(join(store, 'search.json'), buildSearchJson(files));
  return { root, tools: createTools({ root, storeDir: store }) };
}

describe('mcp tools', () => {
  it('overview reports counts', async () => {
    const { tools } = fixture();
    expect(await tools.flow_get_vault_overview({})).toMatchObject({ notes: 4, broken: 1, orphans: 1 });
  });
  it('find_docs searches and filters by tag', async () => {
    const { tools } = fixture();
    expect((await tools.flow_find_docs({ query: 'kubernetes' })).map((r: any) => r.path)).toEqual(['b.md']);
    expect((await tools.flow_find_docs({ query: 'alpha', tag: 'alpha' })).map((r: any) => r.path)).toEqual(['a.md']);
  });
  it('get_doc reads a note and refuses paths outside the vault', async () => {
    const { tools } = fixture();
    expect((await tools.flow_get_doc({ path: 'c.md' })).content).toContain('Alone');
    await expect(tools.flow_get_doc({ path: '../etc/passwd' })).rejects.toThrow(/outside/i);
    await expect(tools.flow_get_doc({ path: 'c.txt' })).rejects.toThrow(/markdown/i);
  });
  it('get_related walks links in both directions up to N hops', async () => {
    const { tools } = fixture();
    expect((await tools.flow_get_related({ path: 'd.md', hops: 1 })).map((r: any) => r.path)).toEqual(['b.md']);
    expect((await tools.flow_get_related({ path: 'd.md', hops: 2 })).map((r: any) => r.path).sort()).toEqual(['a.md', 'b.md']);
  });
  it('find_issues lists broken links and isolated docs', async () => {
    const { tools } = fixture();
    expect((await tools.flow_find_issues({ kind: 'broken_links' }))[0]).toMatchObject({ from: 'a.md', target: 'ghost' });
    expect(await tools.flow_find_issues({ kind: 'isolated_docs' })).toEqual(['c.md']);
  });
  it('review comments are listed with line numbers', async () => {
    const { tools } = fixture();
    expect(await tools.flow_get_review_comments({})).toEqual([{ path: 'a.md', line: 6, text: 'fix this' }]);
  });
  it('validate and syntax reuse the linter and registry', async () => {
    const { tools } = fixture();
    expect((await tools.flow_validate({ markdown: '> [!NOPE]\n' }))[0]).toMatchObject({ code: 'unknown-alert' });
    expect(await tools.flow_get_syntax({})).toContain('Wikilink');
  });
  it('update_frontmatter sets properties and adds tags without losing the body', async () => {
    const { tools, root } = fixture();
    await tools.flow_update_frontmatter({ path: 'a.md', set: { status: 'done' }, add_tags: ['beta'] });
    const text = readFileSync(join(root, 'a.md'), 'utf8');
    expect(text).toMatch(/^---\n[\s\S]*status: done[\s\S]*\n---\n/);
    expect(text).toMatch(/beta/);
    expect(text).toContain('# Alpha');
  });
  it('create_note never overwrites and fills {{title}}', async () => {
    const { tools, root } = fixture();
    const r = await tools.flow_create_note({ path: 'sub/new.md', title: 'Hello', template: '# {{title}}\n' });
    expect(readFileSync(join(root, 'sub/new.md'), 'utf8')).toBe('# Hello\n');
    expect(r.created).toBe('sub/new.md');
    await expect(tools.flow_create_note({ path: 'a.md', title: 'x' })).rejects.toThrow(/exists/i);
    expect(existsSync(join(root, '../escape.md'))).toBe(false);
    await expect(tools.flow_create_note({ path: '../escape.md', title: 'x' })).rejects.toThrow(/outside/i);
  });
});
