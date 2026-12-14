import type { HomeState, HomeToHost, HomeToWebview } from '../shared/homeTypes';

declare function acquireVsCodeApi(): { postMessage(m: HomeToHost): void };
const api = acquireVsCodeApi();
const root = document.getElementById('root')!;
const TABS: [string, string, string][] = [['note', 'note', 'Note'], ['workspace', 'folder', 'Workspace'], ['activity', 'pulse', 'Activity']];
let tab = 'note';
let state: HomeState | null = null;
let error: string | null = null;

const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(t); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const cod = (n: string) => `<span class="codicon codicon-${n}" aria-hidden="true"></span>`;
const btn = (label: string, icon: string, run: () => void, cls = 'ui-button') => { const b = el('button', cls); b.innerHTML = `${cod(icon)}<span>${label}</span>`; b.onclick = run; return b; };
const section = (title: string, count?: number) => { const h = el('div', 'home-section'); h.appendChild(el('span', '', title)); if (count !== undefined) h.appendChild(el('span', 'ui-badge', String(count))); return h; };
const row = (text: string, meta: string, click?: () => void) => { const r = el('button', 'home-row'); r.append(el('span', 'grow', text), el('span', 'meta', meta)); if (click) r.onclick = click; return r; };
const open = (path: string) => api.postMessage({ type: 'OPEN', path });
const empty = (t: string) => el('div', 'ui-empty', t);

function notePage(s: HomeState, host: HTMLElement): void {
  if (!s.hasFolder) { host.append(empty('Open a folder'), btn('Open folder', 'folder-opened', () => api.postMessage({ type: 'OPEN_FOLDER' }), 'ui-button primary')); return; }
  if (s.noteOutside) { host.appendChild(empty('Note is outside the workspace')); return; }
  if (!s.note) { host.appendChild(empty('No note open')); host.appendChild(section('Recent', s.workspace.recent.length)); s.workspace.recent.forEach((p) => host.appendChild(row(p.split('/').pop()!.replace(/\.md$/i, ''), p, () => open(p)))); return; }
  const n = s.note;
  const card = el('div', 'home-card'); card.append(el('div', 'home-card-title', n.title), el('div', 'ui-hint', n.path));
  host.appendChild(card);
  host.appendChild(section('Link problems', n.problems.length));
  if (!n.problems.length) host.appendChild(empty('No link problems'));
  n.problems.forEach((p) => host.appendChild(row(p.target, p.reason === 'missing-file' ? 'File not found' : 'Heading not found', () => open(n.path))));
  host.appendChild(section('Connections'));
  host.appendChild(row('Outgoing links', String(n.outgoing)));
  host.appendChild(row('Incoming links', String(n.incoming)));
  host.appendChild(btn('Open graph', 'graph', () => api.postMessage({ type: 'OPEN_GRAPH' })));
}

function workspacePage(s: HomeState, host: HTMLElement): void {
  if (!s.hasFolder) return void host.appendChild(empty('Open a folder'));
  const w = s.workspace;
  const card = el('div', 'home-card');
  card.append(el('div', 'home-card-title', 'Knowledge graph'), el('div', 'ui-hint', `${w.notes} notes, ${w.tags} tags, ${w.orphans} orphans`));
  const actions = el('div', 'home-actions'); actions.append(btn('Open graph', 'graph', () => api.postMessage({ type: 'OPEN_GRAPH' })), btn('Rebuild', 'refresh', () => api.postMessage({ type: 'REBUILD' }), 'ui-button ghost'));
  card.appendChild(actions); host.appendChild(card);
  host.appendChild(section('Needs attention', w.broken));
  if (!w.attention.length) host.appendChild(empty('No link problems'));
  w.attention.slice(0, 5).forEach((a) => host.appendChild(row(a.target, a.from, () => open(a.from))));
  if (w.attention.length > 5) host.appendChild(btn(`Show all (${w.attention.length})`, 'chevron-down', () => { tab = 'activity'; render(); }, 'ui-button ghost'));
  host.appendChild(btn('Re-scan links', 'refresh', () => api.postMessage({ type: 'RESCAN' }), 'ui-button ghost'));
  host.appendChild(section('Recent', w.recent.length));
  w.recent.forEach((p) => host.appendChild(row(p.split('/').pop()!.replace(/\.md$/i, ''), p, () => open(p))));
  host.appendChild(section('Create'));
  host.appendChild(btn('New note', 'new-file', () => api.postMessage({ type: 'NEW_NOTE' }), 'ui-button primary'));
}

function activityPage(s: HomeState, host: HTMLElement): void {
  host.appendChild(section('Running', s.activity.running.length));
  if (!s.activity.running.length) host.appendChild(empty('Nothing is running'));
  s.activity.running.forEach((r) => { const x = row(r.label, r.phase); x.prepend(el('span', 'ui-spinner')); host.appendChild(x); });
  host.appendChild(section('Problems', s.activity.problems.length));
  if (!s.activity.problems.length) host.appendChild(empty('No problems'));
  s.activity.problems.forEach((p) => host.appendChild(row(p.text, p.path, () => open(p.path))));
  host.appendChild(section('Index'));
  s.activity.index.forEach((i) => host.appendChild(row(i.label, i.value)));
}

function render(): void {
  root.innerHTML = '';
  const bar = el('div', 'home-tabs'); bar.setAttribute('role', 'tablist');
  for (const [id, icon, label] of TABS) {
    const b = el('button', 'home-tab'); b.innerHTML = cod(icon); b.title = label; b.setAttribute('aria-label', label); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', String(id === tab));
    b.onclick = () => { tab = id; render(); };
    bar.appendChild(b);
  }
  const page = el('div', 'home-page');
  page.appendChild(el('h2', 'home-title', TABS.find((t) => t[0] === tab)![2]));
  if (error) { const e = el('div', 'ui-inline-error'); e.innerHTML = `${cod('error')}<span>${error}</span>`; e.appendChild(btn('Retry', 'refresh', () => { error = null; api.postMessage({ type: 'READY' }); render(); }, 'ui-button ghost')); page.appendChild(e); }
  else if (!state) { const l = el('div', 'ui-empty'); l.setAttribute('aria-busy', 'true'); l.innerHTML = '<span class="ui-spinner"></span> Loading…'; page.appendChild(l); }
  else (tab === 'note' ? notePage : tab === 'workspace' ? workspacePage : activityPage)(state, page);
  root.append(bar, page);
  if (state) {
    const strip = el('button', 'home-strip'); strip.title = 'Open Activity';
    strip.innerHTML = `<span class="status-dot ${state.strip.tone}"></span><span>${state.strip.text}</span>`;
    strip.onclick = () => { tab = 'activity'; render(); };
    root.appendChild(strip);
  }
}

window.addEventListener('message', (ev: MessageEvent<HomeToWebview>) => {
  if (ev.data.type === 'STATE') { state = ev.data.state; error = null; } else error = ev.data.message;
  render();
});
render();
api.postMessage({ type: 'READY' });
