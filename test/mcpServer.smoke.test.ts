/** Spawns the built stdio server and speaks MCP to it. Skipped when dist/ has not been built. */
import { spawn } from 'child_process';
import { existsSync, mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { parseNote } from '../src/core/vault/parseNote';
import { buildGraph } from '../src/core/vault/graph';
import { atomicWriteJson, buildGraphJson, buildSearchJson } from '../src/core/vault/store';

const SERVER = join(__dirname, '../dist/mcp-server.js');
const run = existsSync(SERVER) ? describe : describe.skip;

run('mcp server over stdio', () => {
  it('lists tools and answers a call', async () => {
    const root = mkdtempSync(join(tmpdir(), 'ws-'));
    const store = mkdtempSync(join(tmpdir(), 'st-'));
    const files = { 'a.md': '# A\n\nhello world\n' };
    writeFileSync(join(root, 'a.md'), files['a.md']);
    const notes = [parseNote('a.md', files['a.md'])];
    atomicWriteJson(join(store, 'graph.json'), buildGraphJson(notes, buildGraph(notes)));
    atomicWriteJson(join(store, 'search.json'), buildSearchJson(files));

    const child = spawn('node', [SERVER, '--root', root, '--store', store]);
    const pending = new Map<number, (m: any) => void>();
    let buf = '';
    child.stdout.on('data', (d) => {
      buf += d;
      for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 1);
        if (line.trim()) { const m = JSON.parse(line); pending.get(m.id)?.(m); }
      }
    });
    const rpc = (id: number, method: string, params: object) =>
      new Promise<any>((res) => { pending.set(id, res); child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });

    try {
      await rpc(1, 'initialize', { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 't', version: '0' } });
      child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');
      const list = await rpc(2, 'tools/list', {});
      expect(list.result.tools.map((t: any) => t.name)).toEqual(expect.arrayContaining(['flow_find_docs', 'flow_get_doc', 'flow_create_note']));
      const call = await rpc(3, 'tools/call', { name: 'flow_find_docs', arguments: { query: 'hello' } });
      expect(call.result.content[0].text).toContain('a.md');
      const bad = await rpc(4, 'tools/call', { name: 'flow_get_doc', arguments: { path: '../x.md' } });
      expect(bad.result.isError).toBe(true);
    } finally {
      child.kill();
    }
  }, 20000);
});
