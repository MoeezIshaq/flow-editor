import { PAGES, LABELS, matchesSearch } from '../shared/settingsPages';
import type { DoctorCheck, SettingsToHost, SettingsToWebview } from '../shared/settingsPages';
import { SETTINGS } from '../shared/settingsRegistry';

declare function acquireVsCodeApi(): { postMessage(m: SettingsToHost): void };
const api = acquireVsCodeApi();
const root = document.getElementById('root')!;
let values: Record<string, unknown> = {};
let modified = new Set<string>();
let page = 'editor';
let search = '';
let checks: DoctorCheck[] = [];
const timers = new Map<string, ReturnType<typeof setTimeout>>();

const el = <K extends keyof HTMLElementTagNameMap>(t: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(t); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const cod = (n: string) => `<span class="codicon codicon-${n}" aria-hidden="true"></span>`;
const save = (key: string, value: unknown) => api.postMessage({ type: 'SET', key, value });
const debounced = (key: string, value: unknown) => { clearTimeout(timers.get(key)); timers.set(key, setTimeout(() => save(key, value), 400)); };

function control(key: string): HTMLElement {
  const def = (SETTINGS as Record<string, any>)[key];
  const v = values[key];
  if (def.type === 'boolean') {
    const b = el('button', 'ui-switch');
    b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(!!v)); b.setAttribute('aria-label', LABELS[key].label);
    b.onclick = () => { const on = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', String(on)); save(key, on); };
    return b;
  }
  if (def.enum && def.enum.length <= 4) {
    const g = el('div', 'ui-segmented'); g.setAttribute('role', 'radiogroup');
    for (const o of def.enum as string[]) {
      const b = el('button', '', o === 'hr' ? 'Rule' : o === 'h1' ? 'H1' : o === 'h12' ? 'H1 and H2' : o === 'none' ? 'None' : o === 'sameNameFolder' ? 'Same-name folder' : o === 'relativeToDocument' ? 'Next to document' : o === 'workspaceFolder' ? 'Workspace' : o[0].toUpperCase() + o.slice(1));
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(v === o));
      b.onclick = () => save(key, o);
      g.appendChild(b);
    }
    return g;
  }
  if (def.enum) {
    const s = el('select', 'ui-select');
    for (const o of def.enum as string[]) s.add(new Option(o, o));
    s.value = String(v);
    s.onchange = () => save(key, s.value);
    return s;
  }
  if (def.type === 'number') {
    const wrap = el('div', 'ui-numrow');
    const n = el('input', 'ui-input'); n.type = 'number'; n.value = String(v ?? ''); n.min = def.minimum ?? ''; n.max = def.maximum ?? ''; n.step = def.maximum && def.maximum <= 3 ? '0.1' : '1';
    n.setAttribute('aria-label', LABELS[key].label);
    n.oninput = () => { const x = Number(n.value); if (n.value !== '' && Number.isFinite(x) && x >= (def.minimum ?? -Infinity) && x <= (def.maximum ?? Infinity)) debounced(key, x); };
    wrap.appendChild(n);
    if (key === 'editorZoomLevel') { const r = el('input'); r.type = 'range'; r.min = '0.7'; r.max = '1.5'; r.step = '0.05'; r.value = String(v); r.setAttribute('aria-label', 'Zoom slider'); r.oninput = () => { n.value = r.value; debounced(key, Number(r.value)); }; wrap.appendChild(r); }
    return wrap;
  }
  if (key === 'linkGuardian.ignore') {
    const t = el('textarea', 'ui-textarea'); t.value = String(v ?? ''); t.rows = 6; t.setAttribute('aria-label', LABELS[key].label);
    t.oninput = () => debounced(key, t.value);
    return t;
  }
  const i = el('input', 'ui-input'); i.value = String(v ?? ''); i.setAttribute('aria-label', LABELS[key].label);
  i.oninput = () => debounced(key, i.value);
  return i;
}

function rowFor(key: string): HTMLElement {
  const r = el('div', 'setting-row'); r.dataset.key = key;
  const text = el('div', 'setting-text');
  const label = el('div', 'setting-label', LABELS[key].label);
  if (modified.has(key)) label.appendChild(el('span', 'ui-chip', 'Modified in Workspace'));
  text.append(label, el('div', 'ui-hint', LABELS[key].help));
  const ctl = el('div', 'setting-control');
  ctl.appendChild(control(key));
  const tick = el('span', 'saved-tick'); tick.innerHTML = `${cod('check')}Saved`; tick.id = `tick-${key}`;
  const reset = el('button', 'ui-icon-button sm'); reset.title = 'Reset to default'; reset.setAttribute('aria-label', `Reset ${LABELS[key].label}`); reset.innerHTML = cod('discard');
  reset.onclick = () => save(key, (SETTINGS as any)[key].default);
  ctl.append(tick, reset);
  r.append(text, ctl);
  return r;
}

function doctorPage(host: HTMLElement): void {
  const run = el('button', 'ui-button'); run.innerHTML = `${cod('refresh')}<span>Re-run</span>`;
  run.onclick = () => api.postMessage({ type: 'RUN', command: 'doctor' });
  host.appendChild(run);
  for (const c of checks) {
    const r = el('div', 'setting-row');
    const dot = el('span', `status-dot ${c.ok ? 'ok' : 'warn'}`); dot.setAttribute('aria-hidden', 'true');
    const t = el('div', 'setting-text'); t.append(el('div', 'setting-label', c.label), el('div', 'ui-hint', c.detail));
    r.append(dot, t, el('span', `ui-badge ${c.ok ? 'success' : 'warning'}`, c.ok ? 'Ready' : 'Missing')); // status is text too, never colour alone
    host.appendChild(r);
  }
  if (!checks.length) host.appendChild(el('div', 'ui-empty', 'Checking tools…'));
}

function mcpPage(host: HTMLElement): void {
  const r = el('div', 'setting-row');
  const t = el('div', 'setting-text'); t.append(el('div', 'setting-label', 'Flow knowledge graph MCP server'), el('div', 'ui-hint', 'Lets external agents read and search your notes. It makes no model calls. Registers the server in this workspace’s .vscode/mcp.json.'));
  const b = el('button', 'ui-button primary', 'Register server');
  b.onclick = () => api.postMessage({ type: 'RUN', command: 'registerMcp' });
  r.append(t, b);
  host.appendChild(r);
}

function render(): void {
  root.innerHTML = '';
  const nav = el('nav', 'settings-nav'); nav.setAttribute('aria-label', 'Settings pages');
  for (const p of PAGES) {
    const b = el('button', 'settings-nav-item'); b.innerHTML = `${cod(p.icon)}<span>${p.label}</span>`;
    b.setAttribute('aria-current', String(p.id === page && !search));
    b.onclick = () => { page = p.id; search = ''; render(); };
    nav.appendChild(b);
  }
  const main = el('main', 'settings-main');
  const q = el('input', 'ui-input'); q.placeholder = 'Search settings'; q.value = search; q.setAttribute('aria-label', 'Search settings');
  q.oninput = () => { search = q.value; render(); (document.querySelector('.settings-main input') as HTMLInputElement)?.focus(); };
  const title = el('h1', 'settings-title', search ? 'Search results' : PAGES.find((p) => p.id === page)!.label);
  main.append(q, title);
  if (search) {
    const keys = Object.keys(SETTINGS).filter((k) => matchesSearch(k, search));
    keys.forEach((k) => main.appendChild(rowFor(k)));
    if (!keys.length) main.appendChild(el('div', 'ui-empty', 'No settings match your search.'));
  } else if (page === 'doctor') {
    PAGES.find((p) => p.id === 'doctor')!.keys.forEach((k) => main.appendChild(rowFor(k)));
    doctorPage(main);
  } else if (page === 'mcp') mcpPage(main);
  else PAGES.find((p) => p.id === page)!.keys.forEach((k) => main.appendChild(rowFor(k)));
  root.append(nav, main);
}

window.addEventListener('message', (ev: MessageEvent<SettingsToWebview>) => {
  const m = ev.data;
  if (m.type === 'STATE') {
    values = m.values; modified = new Set(m.workspaceModified);
    const t = values.theme as string;
    document.body.dataset.theme = t;
    if (values.themeFamily !== 'flow') document.body.dataset.flowTheme = String(values.themeFamily); else delete document.body.dataset.flowTheme;
    if (!(document.activeElement as HTMLElement | null)?.closest?.('.setting-row')) render();
  } else if (m.type === 'SAVED') {
    const tick = document.getElementById(`tick-${m.key}`);
    tick?.classList.add('on');
    setTimeout(() => tick?.classList.remove('on'), 1800);
  } else if (m.type === 'DOCTOR') { checks = m.checks; if (page === 'doctor') render(); }
});
api.postMessage({ type: 'READY' });
