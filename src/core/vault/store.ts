import { createHash } from 'crypto';
import { closeSync, fsyncSync, mkdirSync, openSync, renameSync, writeSync } from 'fs';
import { basename, dirname, posix, win32 } from 'path';
import type { Graph } from './graph';
import type { Note } from './parseNote';

/** Per-user data folder for the index. Deliberately not VS Code's globalStorage, so the MCP server and agents can read it. */
export function flowHome(platform: NodeJS.Platform, env: Record<string, string | undefined>, home: string): string {
  if (platform === 'darwin') return posix.join(home, 'Library/Application Support/flow-editor');
  if (platform === 'win32') return win32.join(env.LOCALAPPDATA ?? win32.join(home, 'AppData\\Local'), 'flow-editor');
  return posix.join(env.XDG_DATA_HOME || posix.join(home, '.local/share'), 'flow-editor');
}

export function workspaceDir(workspaceRoot: string): string {
  const name = basename(workspaceRoot).replace(/[^\w.-]+/g, '-') || 'workspace';
  return `${name}-${createHash('sha256').update(workspaceRoot).digest('hex').slice(0, 16)}`;
}

/** Writes via a temp file in the same folder, fsyncs, then renames: readers never see a half-written file. */
export function atomicWriteJson(file: string, data: unknown): void {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  const fd = openSync(tmp, 'w');
  try {
    writeSync(fd, JSON.stringify(data));
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(tmp, file);
}

export interface GraphJson {
  version: 1;
  meta: { notes: number; broken: number; orphans: number; tags: number; generatedAt: string };
  documents: Record<string, { title: string; tags: string[]; properties: Record<string, unknown>; headings: string[]; outgoing: string[]; incoming: string[] }>;
  tagIndex: Record<string, string[]>;
  orphans: string[];
  brokenLinks: Graph['broken'];
  ambiguousLinks: Graph['ambiguous'];
}

export function buildGraphJson(notes: Note[], g: Graph, generatedAt = new Date().toISOString()): GraphJson {
  return {
    version: 1,
    meta: { notes: notes.length, broken: g.broken.length, orphans: g.orphans.length, tags: Object.keys(g.tagIndex).length, generatedAt },
    documents: Object.fromEntries(notes.map((n) => [n.path, {
      title: n.title, tags: [...n.tags].sort(), properties: n.properties, headings: n.headings.map((h) => h.text),
      outgoing: g.outgoing[n.path] ?? [], incoming: g.backlinks[n.path] ?? [],
    }])),
    tagIndex: g.tagIndex, orphans: g.orphans, brokenLinks: g.broken, ambiguousLinks: g.ambiguous,
  };
}

export const buildSearchJson = (bodies: Record<string, string>) => ({
  version: 1 as const,
  documents: Object.fromEntries(Object.entries(bodies).map(([p, body]) => [p, { body }])),
});
