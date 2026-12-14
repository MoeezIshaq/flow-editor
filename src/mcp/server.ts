import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { createTools } from './tools';

/** stdio MCP server "Flow knowledge graph". No VS Code API, no network, no model calls. Usage: node mcp-server.js --root <vault> --store <index dir> */
function arg(name: string): string {
  const i = process.argv.indexOf(`--${name}`);
  const v = i >= 0 ? process.argv[i + 1] : undefined;
  if (!v) throw new Error(`Missing --${name}`);
  return v;
}

const tools = createTools({ root: arg('root'), storeDir: arg('store') });
const server = new McpServer({ name: 'flow-knowledge-graph', version: '0.0.1' });

const reply = (data: unknown) => ({ content: [{ type: 'text' as const, text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }] });
const guarded = <A>(fn: (a: A) => Promise<unknown>) => async (a: A) => {
  try { return reply(await fn(a)); } catch (e) { return { isError: true, content: [{ type: 'text' as const, text: e instanceof Error ? e.message : String(e) }] }; }
};

server.registerTool('flow_get_vault_overview', { description: 'Counts of notes, broken links, orphans, tags and the top tags.', inputSchema: {} }, guarded(tools.flow_get_vault_overview));
server.registerTool('flow_find_docs', { description: 'Search notes by text; optional tag filter.', inputSchema: { query: z.string(), tag: z.string().optional() } }, guarded(tools.flow_find_docs));
server.registerTool('flow_get_doc', { description: 'Read a markdown note by vault-relative path.', inputSchema: { path: z.string() } }, guarded(tools.flow_get_doc));
server.registerTool('flow_get_related', { description: 'Notes linked to or from a note, 1-3 hops.', inputSchema: { path: z.string(), hops: z.number().int().min(1).max(3).optional(), direction: z.enum(['around', 'incoming']).optional() } }, guarded(tools.flow_get_related));
server.registerTool('flow_find_issues', { description: 'Broken links or isolated (orphan) notes.', inputSchema: { kind: z.enum(['broken_links', 'isolated_docs']) } }, guarded(tools.flow_find_issues));
server.registerTool('flow_get_review_comments', { description: 'Open %%review comments%% that must be addressed and deleted.', inputSchema: { path: z.string().optional() } }, guarded(tools.flow_get_review_comments));
server.registerTool('flow_validate', { description: 'Lint markdown for Flow syntax problems.', inputSchema: { markdown: z.string() } }, guarded(tools.flow_validate));
server.registerTool('flow_get_syntax', { description: 'Reference for Flow extended markdown syntax.', inputSchema: {} }, guarded(tools.flow_get_syntax));
server.registerTool('flow_update_frontmatter', { description: 'Set frontmatter properties and add tags. Body is untouched.', inputSchema: { path: z.string(), set: z.record(z.string(), z.unknown()).optional(), add_tags: z.array(z.string()).optional() } }, guarded(tools.flow_update_frontmatter));
server.registerTool('flow_create_note', { description: 'Create a note; never overwrites. {{title}} in the template is replaced.', inputSchema: { path: z.string(), title: z.string().optional(), template: z.string().optional() } }, guarded(tools.flow_create_note));

void server.connect(new StdioServerTransport());
