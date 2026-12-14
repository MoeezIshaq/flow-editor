export interface HomeNote { title: string; path: string; outgoing: number; incoming: number; problems: { target: string; reason: string }[] }
export interface HomeState {
  note: HomeNote | null; // null = no note open
  noteOutside: boolean; // the open note is outside the workspace
  hasFolder: boolean;
  workspace: { notes: number; broken: number; orphans: number; tags: number; attention: { from: string; target: string; reason: string }[]; recent: string[] };
  activity: { running: { label: string; phase: string }[]; problems: { text: string; path: string }[]; index: { label: string; value: string }[] };
  strip: { tone: 'ok' | 'busy' | 'warn' | 'danger'; text: string };
}
export type HomeToHost = { type: 'READY' } | { type: 'OPEN'; path: string } | { type: 'REBUILD' } | { type: 'RESCAN' } | { type: 'OPEN_GRAPH' } | { type: 'NEW_NOTE' } | { type: 'OPEN_FOLDER' };
export type HomeToWebview = { type: 'STATE'; state: HomeState } | { type: 'ERROR'; message: string };

/** One status strip line from index state and link problems: attention first. */
export function stripFor(o: { indexing: boolean; broken: number; hasFolder: boolean }): HomeState['strip'] {
  if (!o.hasFolder) return { tone: 'warn', text: 'Open a folder to build the knowledge graph.' };
  if (o.indexing) return { tone: 'busy', text: 'Indexing notes…' };
  if (o.broken > 0) return { tone: 'warn', text: `${o.broken} link problem${o.broken === 1 ? '' : 's'} need attention.` };
  return { tone: 'ok', text: 'Index is up to date. No link problems.' };
}
