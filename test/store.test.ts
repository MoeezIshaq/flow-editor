import { mkdtempSync, readFileSync, readdirSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { flowHome, workspaceDir, atomicWriteJson, buildGraphJson, buildSearchJson } from '../src/core/vault/store';
import { parseNote } from '../src/core/vault/parseNote';
import { buildGraph } from '../src/core/vault/graph';

describe('flow home', () => {
  it('uses the platform application-data folder, never VS Code storage', () => {
    expect(flowHome('darwin', {}, '/Users/me')).toBe('/Users/me/Library/Application Support/flow-editor');
    expect(flowHome('win32', { LOCALAPPDATA: 'C:\\L' }, 'C:\\U')).toBe('C:\\L\\flow-editor');
    expect(flowHome('linux', { XDG_DATA_HOME: '/x' }, '/h')).toBe('/x/flow-editor');
    expect(flowHome('linux', {}, '/h')).toBe('/h/.local/share/flow-editor');
  });
  it('disambiguates workspaces with the same name by a path hash', () => {
    const a = workspaceDir('/p/one/notes'), b = workspaceDir('/p/two/notes');
    expect(a).toMatch(/^notes-[0-9a-f]{16}$/);
    expect(a).not.toBe(b);
  });
});

describe('atomic json writes', () => {
  it('writes json and leaves no temp file behind', () => {
    const dir = mkdtempSync(join(tmpdir(), 'flow-'));
    atomicWriteJson(join(dir, 'graph.json'), { a: 1 });
    expect(JSON.parse(readFileSync(join(dir, 'graph.json'), 'utf8'))).toEqual({ a: 1 });
    expect(readdirSync(dir)).toEqual(['graph.json']);
  });
});

describe('graph.json and search.json contracts', () => {
  const notes = [parseNote('a.md', '---\ntags: [x]\nstatus: d\n---\n# A\n\n[[b]] [[nope]] #t\n'), parseNote('b.md', '# B\n\nback [[a]]\n')];
  const g = buildGraph(notes);
  it('graph.json carries per-document links, tags and issues', () => {
    const j = buildGraphJson(notes, g, '2026-01-01T00:00:00.000Z');
    expect(j.meta).toMatchObject({ notes: 2, broken: 1, orphans: 0, generatedAt: '2026-01-01T00:00:00.000Z' });
    expect(j.documents['a.md']).toMatchObject({ title: 'A', tags: ['t', 'x'], properties: { status: 'd' }, outgoing: ['b.md'], incoming: ['b.md'] });
    expect(j.brokenLinks).toEqual([expect.objectContaining({ from: 'a.md', target: 'nope', reason: 'missing-file' })]);
    expect(j.tagIndex).toEqual({ t: ['a.md'], x: ['a.md'] });
  });
  it('search.json carries bodies', () => {
    expect(buildSearchJson({ 'a.md': 'text' })).toEqual({ version: 1, documents: { 'a.md': { body: 'text' } } });
  });
});
